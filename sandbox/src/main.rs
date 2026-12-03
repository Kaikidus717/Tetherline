//! TETHERLINE sandbox server entrypoint.
//!
//! Local LiteSVM execution only. No RPC, no keys, no live trading.

use std::net::SocketAddr;
use std::sync::Arc;

use tetherline_sandbox::{ArtifactSet, SessionConfig, SessionManager, router};

fn mainnet_fetch_enabled() -> bool {
    matches!(
        std::env::var("PHOENIX_MAINNET_BPF_PROGRAMS").as_deref(),
        Ok("1") | Ok("true")
    )
}

#[tokio::main]
async fn main() {
    if let Err(error) = run().await {
        eprintln!("[tetherline-sandbox] fatal: {}", error.message);
        std::process::exit(1);
    }
}

async fn run() -> Result<(), tetherline_sandbox::error::ApiError> {
    if mainnet_fetch_enabled() {
        return Err(tetherline_sandbox::error::ApiError::unavailable(
            "PHOENIX_MAINNET_BPF_PROGRAMS must be unset or 0 at sandbox runtime; \
             local cached artifacts are required and no RPC fetch is allowed",
        ));
    }

    let artifacts = ArtifactSet::resolve().map_err(|message| {
        tetherline_sandbox::error::ApiError::unavailable(format!(
            "artifact preflight failed: {message}"
        ))
    })?;
    for mismatch in artifacts.mismatches() {
        eprintln!("[tetherline-sandbox] WARNING artifact hash mismatch: {mismatch}");
    }
    for artifact in &artifacts.artifacts {
        eprintln!(
            "[tetherline-sandbox] artifact {} {} bytes sha256={} matches={}",
            artifact.name, artifact.bytes, artifact.sha256, artifact.matches_expected
        );
    }

    let config = SessionConfig::from_env().map_err(|message| {
        tetherline_sandbox::error::ApiError::bad_request(format!("config error: {message}"))
    })?;
    let manager = Arc::new(SessionManager::new(config, Arc::new(artifacts)));
    manager.probe()?;

    let bind = std::env::var("SANDBOX_BIND")
        .unwrap_or_else(|_| "127.0.0.1:8787".to_string())
        .parse::<SocketAddr>()
        .map_err(|error| {
            tetherline_sandbox::error::ApiError::bad_request(format!(
                "invalid SANDBOX_BIND: {error}"
            ))
        })?;
    let allow_public = matches!(
        std::env::var("SANDBOX_ALLOW_PUBLIC_BIND").as_deref(),
        Ok("1") | Ok("true")
    );
    if !bind.ip().is_loopback() && !allow_public {
        return Err(tetherline_sandbox::error::ApiError::bad_request(format!(
            "refusing non-loopback SANDBOX_BIND {bind}: the sandbox has no authentication. \
             Set SANDBOX_ALLOW_PUBLIC_BIND=1 only behind an authenticated, rate-limited proxy"
        )));
    }
    let app = router(Arc::clone(&manager));
    let listener = tokio::net::TcpListener::bind(bind).await.map_err(|error| {
        tetherline_sandbox::error::ApiError::unavailable(format!("cannot bind {bind}: {error}"))
    })?;

    eprintln!(
        "[tetherline-sandbox] listening on http://{bind} (mode=litesvm live=false sessions={})",
        manager.max_sessions()
    );
    axum::serve(listener, app).await.map_err(|error| {
        tetherline_sandbox::error::ApiError::internal(format!("server error: {error}"))
    })
}
