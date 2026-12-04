//! Service authentication, in-process rate limiting, and CORS policy.
//!
//! Every route except the read-only `/health` requires a server-to-server
//! shared secret when `SANDBOX_AUTH_TOKEN` is configured. Public binds refuse
//! to start without it; loopback development may run unauthenticated.

use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::{Arc, Mutex};
use std::time::{SystemTime, UNIX_EPOCH};

use axum::Json;
use axum::extract::{ConnectInfo, Request, State};
use axum::http::{HeaderValue, Method, StatusCode, header};
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};
use tower_http::cors::{AllowOrigin, CorsLayer};

fn env_u32(key: &str, default: u32) -> u32 {
    std::env::var(key)
        .ok()
        .and_then(|value| value.parse().ok())
        .unwrap_or(default)
}

#[derive(Clone)]
pub struct Guard {
    token: Option<String>,
    pub create_per_min: u32,
    pub simulate_per_min: u32,
    pub place_per_min: u32,
    pub reset_per_min: u32,
    pub allowed_origins: Vec<String>,
    windows: Arc<Mutex<HashMap<(String, u8), (u64, u32)>>>,
}

impl Default for Guard {
    fn default() -> Self {
        Self {
            token: None,
            create_per_min: 6,
            simulate_per_min: 60,
            place_per_min: 30,
            reset_per_min: 10,
            allowed_origins: Vec::new(),
            windows: Arc::new(Mutex::new(HashMap::new())),
        }
    }
}

impl Guard {
    pub fn from_env() -> Self {
        Self {
            token: std::env::var("SANDBOX_AUTH_TOKEN")
                .ok()
                .map(|value| value.trim().to_string())
                .filter(|value| !value.is_empty()),
            create_per_min: env_u32("SANDBOX_RATE_CREATE_PER_MIN", 6),
            simulate_per_min: env_u32("SANDBOX_RATE_SIMULATE_PER_MIN", 60),
            place_per_min: env_u32("SANDBOX_RATE_PLACE_PER_MIN", 30),
            reset_per_min: env_u32("SANDBOX_RATE_RESET_PER_MIN", 10),
            allowed_origins: std::env::var("SANDBOX_ALLOWED_ORIGINS")
                .ok()
                .map(|value| {
                    value
                        .split(',')
                        .map(|origin| origin.trim().to_string())
                        .filter(|origin| !origin.is_empty())
                        .collect()
                })
                .unwrap_or_default(),
            windows: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    pub fn with_token(token: &str) -> Self {
        Self {
            token: Some(token.to_string()),
            ..Self::default()
        }
    }

    pub fn token_present(&self) -> bool {
        self.token.is_some()
    }

    /// Fixed-window, per-process counters keyed by (client, class). Per-instance
    /// guarantees only; distributed limiting would need shared storage.
    fn allow(&self, client: &str, class: u8, limit: u32) -> bool {
        if limit == 0 {
            return false;
        }
        let minute = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|duration| duration.as_secs() / 60)
            .unwrap_or(0);
        let mut windows = self.windows.lock().expect("rate map poisoned");
        if windows.len() > 4096 {
            windows.retain(|_, (window, _)| *window == minute);
        }
        let entry = windows
            .entry((client.to_string(), class))
            .or_insert((minute, 0));
        if entry.0 != minute {
            *entry = (minute, 0);
        }
        entry.1 += 1;
        entry.1 <= limit
    }

    pub fn cors_layer(&self) -> Option<CorsLayer> {
        if self.allowed_origins.is_empty() {
            return None;
        }
        let origins: Vec<HeaderValue> = self
            .allowed_origins
            .iter()
            .filter_map(|origin| origin.parse::<HeaderValue>().ok())
            .collect();
        if origins.is_empty() {
            return None;
        }
        Some(
            CorsLayer::new()
                .allow_origin(AllowOrigin::list(origins))
                .allow_methods([Method::GET, Method::POST])
                .allow_headers([
                    header::CONTENT_TYPE,
                    header::AUTHORIZATION,
                    header::HeaderName::from_static("x-session-id"),
                    header::HeaderName::from_static("idempotency-key"),
                ]),
        )
    }
}

/// Constant-time byte comparison for the shared secret.
pub fn ct_eq(a: &str, b: &str) -> bool {
    let a = a.as_bytes();
    let b = b.as_bytes();
    if a.len() != b.len() {
        return false;
    }
    let mut diff = 0u8;
    for index in 0..a.len() {
        diff |= a[index] ^ b[index];
    }
    diff == 0
}

/// Public binds must carry a service credential; loopback development may run
/// unauthenticated with an explicit warning.
pub fn check_startup(
    bind: SocketAddr,
    allow_public: bool,
    token_present: bool,
) -> Result<(), String> {
    if bind.ip().is_loopback() {
        return Ok(());
    }
    if !allow_public {
        return Err(format!(
            "refusing non-loopback SANDBOX_BIND {bind}: set SANDBOX_ALLOW_PUBLIC_BIND=1 behind an authenticated, rate-limited proxy"
        ));
    }
    if !token_present {
        return Err(
            "refusing public bind without SANDBOX_AUTH_TOKEN: configure the shared service secret \
             (Vercel proxy + Render environment) or bind loopback for development"
                .to_string(),
        );
    }
    Ok(())
}

fn unauthorized() -> Response {
    (
        StatusCode::UNAUTHORIZED,
        Json(serde_json::json!({
            "ok": false,
            "error": {
                "code": "unauthorized",
                "message": "A valid service credential is required."
            }
        })),
    )
        .into_response()
}

fn too_many() -> Response {
    (
        StatusCode::TOO_MANY_REQUESTS,
        [(header::RETRY_AFTER, "60")],
        Json(serde_json::json!({
            "ok": false,
            "error": {
                "code": "rate_limited",
                "message": "Rate limit exceeded; retry after 60 seconds."
            }
        })),
    )
        .into_response()
}

fn client_key(request: &Request, trust_forwarded: bool) -> String {
    // X-Forwarded-For is honoured only on authenticated requests: the Vercel
    // proxy sets it for the real client, but a direct unauthenticated caller
    // could send any value. Without authentication fall back to the socket peer.
    trust_forwarded
        .then(|| {
            request
                .headers()
                .get("x-forwarded-for")
                .and_then(|value| value.to_str().ok())
                .and_then(|value| value.split(',').next())
                .map(|value| value.trim().to_string())
                .filter(|value| !value.is_empty())
        })
        .flatten()
        .or_else(|| {
            request
                .extensions()
                .get::<ConnectInfo<SocketAddr>>()
                .map(|info| info.0.ip().to_string())
        })
        .unwrap_or_else(|| "unknown".to_string())
}

pub async fn guard_middleware(
    State(guard): State<Guard>,
    request: Request,
    next: Next,
) -> Response {
    let method = request.method().clone();
    let path = request.uri().path().to_string();

    // /health stays public for hosting readiness checks; CORS preflights never
    // carry credentials.
    if method == Method::OPTIONS || (method == Method::GET && path == "/health") {
        return next.run(request).await;
    }

    let authenticated = guard.token.is_some();
    if let Some(token) = guard.token.as_deref() {
        let presented = request
            .headers()
            .get(header::AUTHORIZATION)
            .and_then(|value| value.to_str().ok())
            .and_then(|value| value.strip_prefix("Bearer "))
            .map(|value| ct_eq(value, token))
            .unwrap_or(false);
        if !presented {
            return unauthorized();
        }
    }

    let class = match (method.as_str(), path.as_str()) {
        ("POST", "/session") => Some((0u8, guard.create_per_min)),
        ("POST", "/simulate") => Some((1, guard.simulate_per_min)),
        ("POST", "/place") => Some((2, guard.place_per_min)),
        ("POST", "/reset") => Some((3, guard.reset_per_min)),
        _ => None,
    };
    if let Some((class, limit)) = class {
        let client = client_key(&request, authenticated);
        if !guard.allow(&client, class, limit) {
            return too_many();
        }
    }

    next.run(request).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn constant_time_comparison_matches_only_equal_secrets() {
        assert!(ct_eq("secret-token", "secret-token"));
        assert!(!ct_eq("secret-token", "secret-tokeX"));
        assert!(!ct_eq("short", "longer-secret"));
        assert!(!ct_eq("", "x"));
    }

    #[test]
    fn loopback_may_run_without_a_secret() {
        let bind: SocketAddr = "127.0.0.1:8787".parse().unwrap();
        assert!(check_startup(bind, false, false).is_ok());
    }

    #[test]
    fn public_bind_without_a_secret_is_refused() {
        let bind: SocketAddr = "0.0.0.0:8787".parse().unwrap();
        assert!(check_startup(bind, true, false).is_err());
        assert!(check_startup(bind, true, true).is_ok());
        assert!(
            check_startup(bind, false, true).is_err(),
            "non-loopback needs the explicit opt-in"
        );
    }

    #[test]
    fn rate_window_blocks_after_the_limit() {
        let guard = Guard::default();
        assert!(guard.allow("1.2.3.4", 0, 2));
        assert!(guard.allow("1.2.3.4", 0, 2));
        assert!(
            !guard.allow("1.2.3.4", 0, 2),
            "third request within the window must be limited"
        );
        assert!(
            guard.allow("5.6.7.8", 0, 2),
            "other clients keep their own window"
        );
    }
}
