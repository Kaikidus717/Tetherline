//! TETHERLINE judge-facing LiteSVM sandbox.

use std::net::SocketAddr;

pub mod api;
pub mod dto;
pub mod error;
pub mod execution;
pub mod provenance;
pub mod session;

pub use api::router;
pub use provenance::ArtifactSet;
pub use session::{SessionConfig, SessionManager};

/// Refuse a non-loopback listen address unless the operator explicitly opts in.
///
/// The service has no authentication, so a public bind is only acceptable
/// behind an authenticated reverse proxy with per-IP rate limiting.
pub fn validate_bind(bind: SocketAddr, allow_public: bool) -> Result<(), String> {
    if bind.ip().is_loopback() || allow_public {
        return Ok(());
    }
    Err(format!(
        "refusing non-loopback SANDBOX_BIND {bind}: the sandbox has no authentication. \
         Set SANDBOX_ALLOW_PUBLIC_BIND=1 only behind an authenticated, rate-limited proxy"
    ))
}
