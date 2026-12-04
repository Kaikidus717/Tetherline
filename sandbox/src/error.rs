//! Structured API errors.

use axum::{
    Json,
    http::StatusCode,
    response::{IntoResponse, Response},
};
use serde::Serialize;

#[derive(Clone, Debug)]
pub struct ApiError {
    pub status: StatusCode,
    pub code: &'static str,
    pub message: String,
}

#[derive(Clone, Debug, Serialize)]
pub struct ApiErrorBody {
    pub ok: bool,
    pub error: ApiErrorInfo,
}

#[derive(Clone, Debug, Serialize)]
pub struct ApiErrorInfo {
    pub code: String,
    pub message: String,
}

impl ApiError {
    pub fn new(status: StatusCode, code: &'static str, message: impl Into<String>) -> Self {
        Self {
            status,
            code,
            message: message.into(),
        }
    }

    pub fn bad_request(message: impl Into<String>) -> Self {
        Self::new(StatusCode::BAD_REQUEST, "invalid_request", message)
    }

    pub fn session_not_found(id: &str) -> Self {
        Self::new(
            StatusCode::NOT_FOUND,
            "session_not_found",
            format!("unknown session: {id}"),
        )
    }

    pub fn session_expired(id: &str) -> Self {
        Self::new(
            StatusCode::GONE,
            "session_expired",
            format!("session expired: {id}"),
        )
    }

    pub fn too_many_sessions() -> Self {
        Self::new(
            StatusCode::TOO_MANY_REQUESTS,
            "too_many_sessions",
            "session capacity reached; retry after an existing session expires",
        )
    }

    pub fn rate_limited(message: impl Into<String>) -> Self {
        Self::new(StatusCode::TOO_MANY_REQUESTS, "rate_limited", message)
    }

    /// `POST /place` requires an idempotency key so a lost response can be
    /// reconciled without executing a second order.
    pub fn idempotency_key_required() -> Self {
        Self::new(
            StatusCode::BAD_REQUEST,
            "idempotency_key_required",
            "POST /place requires an Idempotency-Key header carrying one stable id per intended order",
        )
    }

    pub fn idempotency_conflict(message: impl Into<String>) -> Self {
        Self::new(StatusCode::CONFLICT, "idempotency_conflict", message)
    }

    pub fn operation_in_progress() -> Self {
        Self::new(
            StatusCode::CONFLICT,
            "operation_in_progress",
            "This operation id is still executing; retry after the first request completes",
        )
    }

    /// Fail-closed provenance gate: required artifacts are missing or do not
    /// match their pinned hashes, so no session may be created.
    pub fn provenance_invalid() -> Self {
        Self::new(
            StatusCode::SERVICE_UNAVAILABLE,
            "provenance_invalid",
            "Artifact provenance is not valid (missing file or hash mismatch); \
             the sandbox refuses to create sessions in this state.",
        )
    }

    pub fn unavailable(message: impl Into<String>) -> Self {
        Self::new(
            StatusCode::SERVICE_UNAVAILABLE,
            "service_unavailable",
            message,
        )
    }

    pub fn timeout() -> Self {
        Self::new(
            StatusCode::GATEWAY_TIMEOUT,
            "session_timeout",
            "session worker did not respond in time",
        )
    }

    pub fn internal(message: impl Into<String>) -> Self {
        Self::new(StatusCode::INTERNAL_SERVER_ERROR, "internal_error", message)
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let body = ApiErrorBody {
            ok: false,
            error: ApiErrorInfo {
                code: self.code.to_string(),
                message: self.message,
            },
        };
        (self.status, Json(body)).into_response()
    }
}

pub type ApiResult<T> = Result<Json<T>, ApiError>;
