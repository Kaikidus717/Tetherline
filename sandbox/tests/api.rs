//! Sandbox integration tests against the real LiteSVM fixture.

use std::sync::Arc;

use axum::{
    Router,
    body::{Body, to_bytes},
    http::{Method, Request, StatusCode, header},
};
use serde_json::{Value, json};
use tetherline_sandbox::{ArtifactSet, SessionConfig, SessionManager, router};
use tower::ServiceExt;

fn test_config() -> SessionConfig {
    SessionConfig {
        ttl_seconds: 120,
        ttl: std::time::Duration::from_secs(120),
        max_sessions: 8,
        max_places: 20,
        max_simulates: 20,
        max_resets: 5,
    }
}

/// Build the test router, failing loudly when any required artifact is missing.
///
/// These tests never skip: a missing Phoenix Eternal, Ember, Hawkeye or
/// TETHERLINE binary must fail the run so the regression matrix cannot appear
/// green without exercising the real programs.
fn test_app_with(config: SessionConfig) -> Router {
    let artifacts = ArtifactSet::resolve().unwrap_or_else(|error| {
        panic!(
            "sandbox tests require Phoenix Eternal, Ember, Hawkeye and TETHERLINE artifacts: {error}"
        )
    });
    router(Arc::new(SessionManager::new(config, Arc::new(artifacts))))
}

fn test_app() -> Router {
    test_app_with(test_config())
}

async fn call(
    app: &Router,
    method: Method,
    uri: &str,
    session: Option<&str>,
    body: Option<Value>,
) -> (StatusCode, Value) {
    let mut builder = Request::builder().method(method).uri(uri);
    if let Some(session) = session {
        builder = builder.header("x-session-id", session);
    }
    let request = match body {
        Some(value) => builder
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from(serde_json::to_vec(&value).unwrap()))
            .unwrap(),
        None => builder.body(Body::empty()).unwrap(),
    };
    let response = app.clone().oneshot(request).await.unwrap();
    let status = response.status();
    let bytes = to_bytes(response.into_body(), usize::MAX).await.unwrap();
    let value = serde_json::from_slice(&bytes).unwrap_or(Value::Null);
    (status, value)
}

async fn create_session(app: &Router, preset: &str) -> (String, Value) {
    let (status, value) = call(
        app,
        Method::POST,
        "/session",
        None,
        Some(json!({ "preset": preset })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "create session: {value}");
    let session_id = value["session"]["sessionId"]
        .as_str()
        .expect("session id")
        .to_string();
    (session_id, value)
}

fn order_body(session: &Value, size: u64) -> Value {
    let price = session["session"]["market"]["defaultBidPriceTicks"]
        .as_str()
        .expect("default bid price");
    json!({
        "side": "bid",
        "numBaseLots": size,
        "priceInTicks": price,
        "matchLimit": 10,
        "minBaseLotsToFill": 1
    })
}

fn assert_session_id_format(session_id: &str) {
    let raw = session_id.strip_prefix("s-").expect("s- prefix");
    assert_eq!(raw.len(), 64, "expected 256 bits of entropy");
    assert!(
        raw.chars().all(|c| c.is_ascii_hexdigit()),
        "session id must be lowercase hex: {session_id}"
    );
}

fn assert_no_fixture_secrets(value: &Value) {
    let text = value.to_string();
    assert!(
        !text.contains("tetherline-agent"),
        "fixture agent seed leaked: {text}"
    );
    assert!(
        !text.contains("keypair_base_seed"),
        "fixture seed field leaked: {text}"
    );
}

#[tokio::test]
async fn creates_an_isolated_session() {
    let app = test_app();
    let (session_id, value) = create_session(&app, "default").await;
    assert_session_id_format(&session_id);
    assert_no_fixture_secrets(&value);
    assert_eq!(value["session"]["execution"]["mode"], "litesvm");
    assert_eq!(value["session"]["execution"]["live"], false);
    assert_eq!(value["limits"]["mandate"]["paused"], false);
    assert_eq!(value["limits"]["mandate"]["ordersUsed"], "0");
    assert_eq!(value["session"]["preset"], "default");
    assert_eq!(value["margin"]["execution"]["outcome"], "read");
    assert_eq!(value["position"]["execution"]["outcome"], "read");
    assert_eq!(value["position"]["position"]["baseLots"], "0");
}

#[tokio::test]
async fn compliant_order_produces_a_real_fill() {
    let app = test_app();
    let (session_id, session) = create_session(&app, "default").await;
    let (status, value) = call(
        &app,
        Method::POST,
        "/place",
        Some(&session_id),
        Some(order_body(&session, 5)),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "place: {value}");
    assert_eq!(value["accepted"], true, "place: {value}");
    assert_eq!(value["execution"]["outcome"], "executed");
    assert_eq!(value["execution"]["simulated"], false);
    assert_eq!(value["execution"]["committed"], true);
    assert_eq!(value["fill"]["size"], "5");
    assert_eq!(value["fill"]["baseOut"], "5");
    assert_eq!(value["state"]["traderBytesUnchanged"], false);
    assert_eq!(value["state"]["mandateBytesUnchanged"], false);
    assert_eq!(value["state"]["positionUnchanged"], false);
    assert_eq!(value["state"]["marginUnchanged"], false);
    assert_eq!(value["state"]["mandateCountersUnchanged"], false);
    assert_eq!(value["state"]["ordersUsedBefore"], "0");
    assert_eq!(value["state"]["ordersUsedAfter"], "1");
    assert_eq!(value["state"]["lastOrderSlotBefore"], "0");
    assert_ne!(value["state"]["lastOrderSlotAfter"], "0");
    assert_no_fixture_secrets(&value);

    let (status, limits) = call(&app, Method::GET, "/limits", Some(&session_id), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(limits["mandate"]["ordersUsed"], "1");
    assert_eq!(limits["mandate"]["paused"], false);

    let (status, position) = call(&app, Method::GET, "/position", Some(&session_id), None).await;
    assert_eq!(status, StatusCode::OK, "position: {position}");
    assert_eq!(position["position"]["baseLots"], "5");
}

#[tokio::test]
async fn risk_breach_order_rolls_back_atomically() {
    let app = test_app();
    let (session_id, session) = create_session(&app, "risk_breach").await;

    // A readonly run of the same post-CPI breach must not be reported as an
    // executed or rejected transaction, and must not touch session state.
    let (status, simulated) = call(
        &app,
        Method::POST,
        "/simulate",
        Some(&session_id),
        Some(order_body(&session, 5)),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "simulate: {simulated}");
    assert_eq!(simulated["accepted"], false, "simulate: {simulated}");
    assert_eq!(simulated["execution"]["outcome"], "simulated");
    assert_eq!(simulated["execution"]["simulated"], true);
    assert_eq!(simulated["execution"]["committed"], false);
    assert_eq!(simulated["refusal"]["rule"], "MAINTENANCE_CAP");
    assert_eq!(simulated["state"]["traderBytesUnchanged"], true);
    assert_eq!(simulated["state"]["mandateCountersUnchanged"], true);
    assert_eq!(simulated["state"]["ordersUsedAfter"], "0");

    let (status, value) = call(
        &app,
        Method::POST,
        "/place",
        Some(&session_id),
        Some(order_body(&session, 5)),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "place: {value}");
    assert_eq!(value["accepted"], false, "place: {value}");
    assert_eq!(value["execution"]["outcome"], "rejected");
    assert_eq!(value["execution"]["simulated"], false);
    assert_eq!(value["execution"]["committed"], false);
    assert_eq!(value["refusal"]["rule"], "MAINTENANCE_CAP");
    assert_eq!(value["state"]["traderBytesUnchanged"], true);
    assert_eq!(value["state"]["mandateBytesUnchanged"], true);
    assert_eq!(value["state"]["positionUnchanged"], true);
    assert_eq!(value["state"]["marginUnchanged"], true);
    assert_eq!(value["state"]["mandateCountersUnchanged"], true);
    assert_eq!(value["state"]["ordersUsedBefore"], "0");
    assert_eq!(value["state"]["ordersUsedAfter"], "0");
    assert_eq!(value["state"]["lastOrderSlotAfter"], "0");
    assert!(
        value["logs"]
            .as_array()
            .expect("logs")
            .iter()
            .any(|line| line
                .as_str()
                .is_some_and(|line| line.contains("TETHERLINE_MAINTENANCE_CAP"))),
        "missing MAINTENANCE_CAP log: {value}"
    );

    let (status, limits) = call(&app, Method::GET, "/limits", Some(&session_id), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(limits["mandate"]["ordersUsed"], "0");
    let (status, position) = call(&app, Method::GET, "/position", Some(&session_id), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(position["position"]["baseLots"], "0");
}

#[tokio::test]
async fn simulate_is_read_only_and_previews_post_state() {
    let app = test_app();
    let (session_id, session) = create_session(&app, "default").await;

    let (status, value) = call(
        &app,
        Method::POST,
        "/simulate",
        Some(&session_id),
        Some(order_body(&session, 5)),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "simulate: {value}");
    assert_eq!(value["accepted"], true, "simulate: {value}");
    assert_eq!(value["execution"]["outcome"], "simulated");
    assert_eq!(value["execution"]["simulated"], true);
    assert_eq!(value["execution"]["committed"], false);
    assert_eq!(value["fill"]["size"], "5");
    assert_eq!(value["fill"]["baseOut"], "5");
    // The session itself must be byte-for-byte unchanged.
    assert_eq!(value["state"]["traderBytesUnchanged"], true);
    assert_eq!(value["state"]["mandateBytesUnchanged"], true);
    assert_eq!(value["state"]["positionUnchanged"], true);
    assert_eq!(value["state"]["marginUnchanged"], true);
    assert_eq!(value["state"]["mandateCountersUnchanged"], true);
    assert_eq!(value["state"]["ordersUsedAfter"], "0");
    // POST is the real preview from the readonly run, not the unchanged state.
    assert_eq!(
        value["post"]["freeCollateralQuoteLots"],
        value["fill"]["postFree"]
    );
    assert_eq!(
        value["pre"]["freeCollateralQuoteLots"],
        value["fill"]["preFree"]
    );
    assert_eq!(value["postPosition"]["baseLots"], "5");

    let (status, limits) = call(&app, Method::GET, "/limits", Some(&session_id), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(limits["mandate"]["ordersUsed"], "0");
    let (status, position) = call(&app, Method::GET, "/position", Some(&session_id), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(position["position"]["baseLots"], "0");

    // The same order still fills for real, proving the simulation consumed
    // neither mandate counters nor market liquidity.
    let (status, placed) = call(
        &app,
        Method::POST,
        "/place",
        Some(&session_id),
        Some(order_body(&session, 5)),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "place after simulate: {placed}");
    assert_eq!(placed["accepted"], true);
    assert_eq!(placed["execution"]["outcome"], "executed");
    assert_eq!(placed["state"]["ordersUsedAfter"], "1");
}

#[tokio::test]
async fn pause_blocks_orders_and_resume_restores_them() {
    let app = test_app();
    let (session_id, session) = create_session(&app, "default").await;

    let (status, paused) = call(&app, Method::POST, "/pause", Some(&session_id), None).await;
    assert_eq!(status, StatusCode::OK, "pause: {paused}");
    assert_eq!(paused["paused"], true);
    assert_eq!(paused["mandate"]["paused"], true);
    assert_eq!(paused["execution"]["outcome"], "executed");

    let (status, refused) = call(
        &app,
        Method::POST,
        "/place",
        Some(&session_id),
        Some(order_body(&session, 5)),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "paused place: {refused}");
    assert_eq!(refused["accepted"], false, "paused place: {refused}");
    assert_eq!(refused["execution"]["outcome"], "rejected");
    assert_eq!(refused["execution"]["committed"], false);
    assert_eq!(refused["refusal"]["rule"], "PAUSED");
    assert_eq!(refused["state"]["paused"], true);
    assert_eq!(refused["state"]["traderBytesUnchanged"], true);
    assert_eq!(refused["state"]["mandateBytesUnchanged"], true);
    assert_eq!(refused["state"]["ordersUsedAfter"], "0");

    let (status, resumed) = call(&app, Method::POST, "/resume", Some(&session_id), None).await;
    assert_eq!(status, StatusCode::OK, "resume: {resumed}");
    assert_eq!(resumed["paused"], false);
    assert_eq!(resumed["mandate"]["paused"], false);

    let (status, placed) = call(
        &app,
        Method::POST,
        "/place",
        Some(&session_id),
        Some(order_body(&session, 5)),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "place after resume: {placed}");
    assert_eq!(placed["accepted"], true, "place after resume: {placed}");
    assert_eq!(placed["execution"]["outcome"], "executed");
    assert_eq!(placed["state"]["ordersUsedAfter"], "1");
}

#[tokio::test]
async fn reset_restores_a_clean_session() {
    let app = test_app();
    let (session_id, session) = create_session(&app, "default").await;

    let (status, placed) = call(
        &app,
        Method::POST,
        "/place",
        Some(&session_id),
        Some(order_body(&session, 5)),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "place: {placed}");
    assert_eq!(placed["state"]["ordersUsedAfter"], "1");

    let (status, reset) = call(&app, Method::POST, "/reset", Some(&session_id), None).await;
    assert_eq!(status, StatusCode::OK, "reset: {reset}");
    assert_eq!(reset["reset"], true);
    assert_eq!(reset["session"]["sessionId"], session_id.as_str());
    assert_eq!(reset["limits"]["mandate"]["ordersUsed"], "0");
    assert_eq!(reset["limits"]["mandate"]["paused"], false);
    assert_eq!(reset["position"]["position"]["baseLots"], "0");
    assert_eq!(reset["margin"]["execution"]["outcome"], "read");

    let (status, placed) = call(
        &app,
        Method::POST,
        "/place",
        Some(&session_id),
        Some(order_body(&session, 5)),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "place after reset: {placed}");
    assert_eq!(placed["accepted"], true);
    assert_eq!(placed["state"]["ordersUsedAfter"], "1");
}

#[tokio::test]
async fn close_ends_the_session() {
    let app = test_app();
    let (session_id, _session) = create_session(&app, "default").await;

    let (status, closed) = call(&app, Method::POST, "/close", Some(&session_id), None).await;
    assert_eq!(status, StatusCode::OK, "close: {closed}");
    assert_eq!(closed["closed"], true);
    assert_eq!(closed["execution"]["outcome"], "executed");
    assert_eq!(closed["execution"]["committed"], true);

    let (status, gone) = call(&app, Method::GET, "/limits", Some(&session_id), None).await;
    assert_eq!(status, StatusCode::NOT_FOUND, "limits after close: {gone}");
    assert_eq!(gone["error"]["code"], "session_not_found");
}

#[tokio::test]
async fn rejects_invalid_orders_and_unknown_sessions() {
    let app = test_app();

    let (status, missing) = call(&app, Method::GET, "/limits", None, None).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(missing["error"]["code"], "invalid_request");

    let (status, unknown) = call(&app, Method::GET, "/limits", Some("missing"), None).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(unknown["error"]["code"], "session_not_found");

    let (session_id, session) = create_session(&app, "default").await;
    let (status, zero) = call(
        &app,
        Method::POST,
        "/place",
        Some(&session_id),
        Some(order_body(&session, 0)),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(zero["error"]["code"], "invalid_request");

    let mut bad_price = order_body(&session, 5);
    bad_price["priceInTicks"] = json!("not-a-number");
    let (status, bad) = call(
        &app,
        Method::POST,
        "/place",
        Some(&session_id),
        Some(bad_price),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "bad price: {bad}");

    let mut unknown_field = order_body(&session, 5);
    unknown_field["extra"] = json!(true);
    let (status, _) = call(
        &app,
        Method::POST,
        "/place",
        Some(&session_id),
        Some(unknown_field),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn enforces_per_session_rate_limits() {
    let config = SessionConfig {
        max_places: 1,
        max_simulates: 1,
        max_resets: 2,
        ..test_config()
    };
    let app = test_app_with(config);
    let (session_id, session) = create_session(&app, "default").await;

    let (status, first) = call(
        &app,
        Method::POST,
        "/simulate",
        Some(&session_id),
        Some(order_body(&session, 5)),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "first simulate: {first}");
    let (status, limited) = call(
        &app,
        Method::POST,
        "/simulate",
        Some(&session_id),
        Some(order_body(&session, 5)),
    )
    .await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(limited["error"]["code"], "rate_limited");

    // A reset must not restore the simulation budget.
    let (status, reset) = call(&app, Method::POST, "/reset", Some(&session_id), None).await;
    assert_eq!(status, StatusCode::OK, "first reset: {reset}");
    let (status, limited) = call(
        &app,
        Method::POST,
        "/simulate",
        Some(&session_id),
        Some(order_body(&session, 5)),
    )
    .await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(limited["error"]["code"], "rate_limited");

    let (status, first) = call(
        &app,
        Method::POST,
        "/place",
        Some(&session_id),
        Some(order_body(&session, 5)),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "first place: {first}");
    let (status, limited) = call(
        &app,
        Method::POST,
        "/place",
        Some(&session_id),
        Some(order_body(&session, 5)),
    )
    .await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(limited["error"]["code"], "rate_limited");

    // A reset must not restore the place budget either.
    let (status, reset) = call(&app, Method::POST, "/reset", Some(&session_id), None).await;
    assert_eq!(status, StatusCode::OK, "second reset: {reset}");
    let (status, limited) = call(
        &app,
        Method::POST,
        "/place",
        Some(&session_id),
        Some(order_body(&session, 5)),
    )
    .await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(limited["error"]["code"], "rate_limited");

    // Reset itself is capped so it cannot be used as a rebuild loop.
    let (status, limited) = call(&app, Method::POST, "/reset", Some(&session_id), None).await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(limited["error"]["code"], "rate_limited");
}

#[tokio::test]
async fn sessions_do_not_share_state() {
    let app = test_app();
    let (first, first_session) = create_session(&app, "default").await;
    let (second, _second_session) = create_session(&app, "default").await;
    assert_ne!(first, second, "session ids must be unique");
    assert_session_id_format(&first);
    assert_session_id_format(&second);

    let (status, placed) = call(
        &app,
        Method::POST,
        "/place",
        Some(&first),
        Some(order_body(&first_session, 5)),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "place: {placed}");
    assert_eq!(placed["state"]["ordersUsedAfter"], "1");

    let (status, first_limits) = call(&app, Method::GET, "/limits", Some(&first), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(first_limits["mandate"]["ordersUsed"], "1");

    let (status, second_limits) = call(&app, Method::GET, "/limits", Some(&second), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(second_limits["mandate"]["ordersUsed"], "0");
    let (status, second_position) = call(&app, Method::GET, "/position", Some(&second), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(second_position["position"]["baseLots"], "0");
}

#[tokio::test]
async fn sessions_are_isolated_under_concurrent_requests() {
    let app = test_app();
    let (first, first_session) = create_session(&app, "default").await;
    let (second, second_session) = create_session(&app, "default").await;

    let (first_result, second_result) = tokio::join!(
        call(
            &app,
            Method::POST,
            "/place",
            Some(&first),
            Some(order_body(&first_session, 5))
        ),
        call(
            &app,
            Method::POST,
            "/place",
            Some(&second),
            Some(order_body(&second_session, 5))
        ),
    );
    assert_eq!(
        first_result.0,
        StatusCode::OK,
        "first concurrent place: {}",
        first_result.1
    );
    assert_eq!(
        second_result.0,
        StatusCode::OK,
        "second concurrent place: {}",
        second_result.1
    );
    assert_eq!(first_result.1["accepted"], true);
    assert_eq!(second_result.1["accepted"], true);
    assert_eq!(first_result.1["state"]["ordersUsedAfter"], "1");
    assert_eq!(second_result.1["state"]["ordersUsedAfter"], "1");

    let (status, first_position) = call(&app, Method::GET, "/position", Some(&first), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(first_position["position"]["baseLots"], "5");
    let (status, second_position) = call(&app, Method::GET, "/position", Some(&second), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(second_position["position"]["baseLots"], "5");
}

#[tokio::test]
async fn concurrent_session_creation_respects_capacity() {
    let config = SessionConfig {
        max_sessions: 1,
        ..test_config()
    };
    let app = test_app_with(config);
    let body = json!({ "preset": "default" });
    let (first, second, third) = tokio::join!(
        call(&app, Method::POST, "/session", None, Some(body.clone())),
        call(&app, Method::POST, "/session", None, Some(body.clone())),
        call(&app, Method::POST, "/session", None, Some(body.clone())),
    );
    let statuses = [first.0, second.0, third.0];
    assert_eq!(
        statuses
            .iter()
            .filter(|status| **status == StatusCode::OK)
            .count(),
        1,
        "exactly one concurrent create may win: {statuses:?}"
    );
    assert_eq!(
        statuses
            .iter()
            .filter(|status| **status == StatusCode::TOO_MANY_REQUESTS)
            .count(),
        2,
        "the other creates must be rate-limited: {statuses:?}"
    );
}

#[test]
fn non_loopback_binding_is_refused_by_default() {
    use std::net::SocketAddr;

    let loopback: SocketAddr = "127.0.0.1:8787".parse().unwrap();
    let ipv6_loopback: SocketAddr = "[::1]:8787".parse().unwrap();
    let public: SocketAddr = "0.0.0.0:8787".parse().unwrap();

    assert!(tetherline_sandbox::validate_bind(loopback, false).is_ok());
    assert!(tetherline_sandbox::validate_bind(ipv6_loopback, false).is_ok());
    let error = tetherline_sandbox::validate_bind(public, false)
        .expect_err("a non-loopback bind must be refused without opt-in");
    assert!(error.contains("refusing non-loopback"));
    assert!(tetherline_sandbox::validate_bind(public, true).is_ok());
}


/// A degraded build (any artifact hash mismatch) must refuse session creation,
/// and /health must not claim execution readiness. Uses the real artifact set
/// with one verification flag falsified - no production hash is modified.
#[tokio::test]
async fn session_creation_is_rejected_when_provenance_is_invalid() {
    let mut artifacts = ArtifactSet::resolve().expect("real artifacts required");
    artifacts.artifacts[0].matches_expected = false;
    let app = router(Arc::new(SessionManager::new(test_config(), Arc::new(artifacts))));

    let (status, value) = call(
        &app,
        Method::POST,
        "/session",
        None,
        Some(json!({ "preset": "default" })),
    )
    .await;
    assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE, "{value}");
    assert_eq!(value["error"]["code"], "provenance_invalid");

    let (hstatus, hvalue) = call(&app, Method::GET, "/health", None, None).await;
    assert_eq!(hstatus, StatusCode::OK);
    assert_eq!(hvalue["ok"], false, "/health must not claim readiness");
    assert_eq!(hvalue["executionReady"], false);
}
