//! TETHERLINE judge-facing LiteSVM sandbox.

use std::net::SocketAddr;

pub mod api;
pub mod auth;
pub mod dto;
pub mod error;
pub mod execution;
pub mod idempotency;
pub mod provenance;
pub mod session;

pub use api::router;
pub use auth::{Guard, check_startup};
pub use provenance::ArtifactSet;
pub use session::{SessionConfig, SessionManager};

/// Refuse a non-loopback listen address unless the operator explicitly opts in.
///
/// This legacy helper assumes a service credential is present. The binary uses
/// [`auth::check_startup`] with the real token state so a public bind without
/// `SANDBOX_AUTH_TOKEN` is refused.
pub fn validate_bind(bind: SocketAddr, allow_public: bool) -> Result<(), String> {
    auth::check_startup(bind, allow_public, true)
}
