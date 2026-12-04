//! Axum HTTP surface for the sandbox.

use std::sync::Arc;

use axum::{
    Json, Router,
    extract::{DefaultBodyLimit, Query, State, rejection::JsonRejection},
    http::HeaderMap,
    routing::{get, post},
};
use serde::Deserialize;

use crate::dto::{
    CloseResponse, CreateSessionRequest, HealthDto, LimitsResponse, MandateStatusResponse,
    MarginResponse, OrderRequest, OrderResponse, PositionResponse, ResetResponse, SessionResponse,
};
use crate::error::{ApiError, ApiResult};
use crate::session::SessionManager;

#[derive(Clone)]
struct AppState {
    manager: Arc<SessionManager>,
}

pub fn router(manager: Arc<SessionManager>, guard: crate::auth::Guard) -> Router {
    let cors = guard.cors_layer();
    let app = Router::new()
        .route("/health", get(health))
        .route("/session", post(create_session))
        .route("/limits", get(limits))
        .route("/margin", get(margin))
        .route("/position", get(position))
        .route("/simulate", post(simulate))
        .route("/place", post(place))
        .route("/pause", post(pause))
        .route("/resume", post(resume))
        .route("/close", post(close))
        .route("/reset", post(reset))
        .layer(DefaultBodyLimit::max(16 * 1024))
        .layer(axum::middleware::from_fn_with_state(
            guard.clone(),
            crate::auth::guard_middleware,
        ))
        .with_state(AppState { manager });
    match cors {
        Some(layer) => app.layer(layer),
        None => app,
    }
}

async fn health(State(state): State<AppState>) -> Json<HealthDto> {
    Json(state.manager.health())
}

async fn create_session(
    State(state): State<AppState>,
    payload: Result<Json<CreateSessionRequest>, JsonRejection>,
) -> ApiResult<SessionResponse> {
    let request = parse_json(payload)?;
    Ok(Json(state.manager.create(request.preset).await?))
}

async fn limits(State(state): State<AppState>, headers: HeaderMap) -> ApiResult<LimitsResponse> {
    let id = session_id(&headers)?;
    Ok(Json(state.manager.limits(&id).await?))
}

async fn margin(State(state): State<AppState>, headers: HeaderMap) -> ApiResult<MarginResponse> {
    let id = session_id(&headers)?;
    Ok(Json(state.manager.margin(&id).await?))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PositionQuery {
    #[serde(default)]
    asset_id: Option<u32>,
}

async fn position(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(query): Query<PositionQuery>,
) -> ApiResult<PositionResponse> {
    let id = session_id(&headers)?;
    Ok(Json(state.manager.position(&id, query.asset_id).await?))
}

async fn simulate(
    State(state): State<AppState>,
    headers: HeaderMap,
    payload: Result<Json<OrderRequest>, JsonRejection>,
) -> ApiResult<OrderResponse> {
    let id = session_id(&headers)?;
    let request = parse_json(payload)?;
    validate_order(&request)?;
    Ok(Json(state.manager.simulate(&id, request).await?))
}

async fn place(
    State(state): State<AppState>,
    headers: HeaderMap,
    payload: Result<Json<OrderRequest>, JsonRejection>,
) -> ApiResult<OrderResponse> {
    let id = session_id(&headers)?;
    let key = idempotency_key(&headers)?;
    let request = parse_json(payload)?;
    validate_order(&request)?;
    Ok(Json(state.manager.place(&id, request, key).await?))
}

async fn pause(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> ApiResult<MandateStatusResponse> {
    let id = session_id(&headers)?;
    Ok(Json(state.manager.pause(&id).await?))
}

async fn resume(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> ApiResult<MandateStatusResponse> {
    let id = session_id(&headers)?;
    Ok(Json(state.manager.resume(&id).await?))
}

async fn close(State(state): State<AppState>, headers: HeaderMap) -> ApiResult<CloseResponse> {
    let id = session_id(&headers)?;
    Ok(Json(state.manager.close(&id).await?))
}

async fn reset(State(state): State<AppState>, headers: HeaderMap) -> ApiResult<ResetResponse> {
    let id = session_id(&headers)?;
    Ok(Json(state.manager.reset(&id).await?))
}

fn session_id(headers: &HeaderMap) -> Result<String, ApiError> {
    let value = headers
        .get("x-session-id")
        .and_then(|value| value.to_str().ok())
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| ApiError::bad_request("missing x-session-id header"))?;
    if value.len() > 128 {
        return Err(ApiError::bad_request("x-session-id is too long"));
    }
    Ok(value.to_string())
}

fn idempotency_key(headers: &HeaderMap) -> Result<String, ApiError> {
    let value = headers
        .get("idempotency-key")
        .and_then(|value| value.to_str().ok())
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(ApiError::idempotency_key_required)?;
    if value.len() > 128 {
        return Err(ApiError::bad_request(
            "Idempotency-Key is too long (max 128 characters)",
        ));
    }
    if !value.chars().all(|c| c.is_ascii_graphic()) {
        return Err(ApiError::bad_request(
            "Idempotency-Key must contain printable ASCII characters only",
        ));
    }
    Ok(value.to_string())
}

fn parse_json<T>(payload: Result<Json<T>, JsonRejection>) -> Result<T, ApiError> {
    payload
        .map(|Json(value)| value)
        .map_err(|rejection| ApiError::bad_request(format!("invalid JSON body: {rejection}")))
}

fn validate_order(request: &OrderRequest) -> Result<(), ApiError> {
    if request.num_base_lots == 0 {
        return Err(ApiError::bad_request(
            "numBaseLots must be greater than zero",
        ));
    }
    if request.num_base_lots > 1_000_000 {
        return Err(ApiError::bad_request(
            "numBaseLots exceeds the sandbox maximum of 1,000,000",
        ));
    }
    if request.price_in_ticks == 0 {
        return Err(ApiError::bad_request(
            "priceInTicks must be greater than zero",
        ));
    }
    if let Some(match_limit) = request.match_limit
        && match_limit > 100_000
    {
        return Err(ApiError::bad_request(
            "matchLimit exceeds the sandbox maximum of 100,000",
        ));
    }
    Ok(())
}
