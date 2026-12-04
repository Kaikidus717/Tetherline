//! Isolated LiteSVM sessions and session lifecycle.

use std::collections::HashMap;
use std::panic::AssertUnwindSafe;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use tetherline_litesvm::{Harness, default_open_args, setup_with_owner_and_paths};
use tokio::sync::oneshot;

use crate::dto::{
    CloseResponse, ExecutionDto, HealthDto, LimitsResponse, MandateStatusResponse, MarginResponse,
    MarketDto, OrderRequest, OrderResponse, PositionResponse, Preset, ResetResponse,
    SessionInfoDto, SessionResponse,
};
use crate::error::ApiError;
use crate::execution;
use crate::idempotency::{Begin, OperationLedger};
use crate::provenance::ArtifactSet;

const SETUP_TIMEOUT: Duration = Duration::from_secs(120);
const RESPONSE_TIMEOUT: Duration = Duration::from_secs(120);
const SESSION_ID_BYTES: usize = 32;
const SESSION_ID_MAX_ATTEMPTS: usize = 8;

#[derive(Clone, Debug)]
pub struct SessionConfig {
    pub ttl_seconds: u64,
    pub ttl: Duration,
    pub max_sessions: usize,
    pub max_places: u64,
    pub max_simulates: u64,
    pub max_resets: u64,
    /// Bounded idempotency-ledger size per session.
    pub idempotency_capacity: usize,
}

impl SessionConfig {
    pub fn from_env() -> Result<Self, String> {
        let ttl_seconds = env_u64("SANDBOX_SESSION_TTL_SECS", 1_800)?;
        if ttl_seconds == 0 {
            return Err("SANDBOX_SESSION_TTL_SECS must be greater than zero".to_string());
        }
        let max_sessions = env_u64("SANDBOX_MAX_SESSIONS", 8)?;
        if max_sessions == 0 {
            return Err("SANDBOX_MAX_SESSIONS must be greater than zero".to_string());
        }
        Ok(Self {
            ttl_seconds,
            ttl: Duration::from_secs(ttl_seconds),
            max_sessions: max_sessions as usize,
            max_places: env_u64("SANDBOX_MAX_PLACES", 50)?,
            max_simulates: env_u64("SANDBOX_MAX_SIMULATES", 200)?,
            max_resets: env_u64("SANDBOX_MAX_RESETS", 10)?,
            idempotency_capacity: env_u64("SANDBOX_IDEMPOTENCY_CAPACITY", 256)? as usize,
        })
    }
}

fn env_u64(key: &str, default: u64) -> Result<u64, String> {
    match std::env::var(key) {
        Ok(value) => value
            .parse()
            .map_err(|error| format!("invalid {key}: {error}")),
        Err(_) => Ok(default),
    }
}

/// 256-bit session identifier from the operating-system CSPRNG.
///
/// The identifier is a bearer capability for one in-memory sandbox session, so
/// it must not be predictable or enumerable. The caller checks for collisions
/// against the live session map before inserting.
fn random_session_id() -> Result<String, ApiError> {
    let mut bytes = [0u8; SESSION_ID_BYTES];
    getrandom::getrandom(&mut bytes).map_err(|error| {
        ApiError::internal(format!("secure session id generation failed: {error}"))
    })?;
    Ok(format!("s-{}", hex::encode(bytes)))
}

#[derive(Clone, Debug)]
pub struct SessionMeta {
    pub id: String,
    pub preset: Preset,
    pub created_at_unix: u64,
    pub ttl_seconds: u64,
    pub ttl: Duration,
    pub max_places: u64,
    pub max_simulates: u64,
    pub max_resets: u64,
    pub idempotency_capacity: usize,
}

struct SessionHandle {
    tx: std::sync::mpsc::Sender<Command>,
    last_active: Arc<Mutex<Instant>>,
}

enum Command {
    Limits(oneshot::Sender<Result<LimitsResponse, ApiError>>),
    Margin(oneshot::Sender<Result<MarginResponse, ApiError>>),
    Position {
        asset_id: Option<u32>,
        respond: oneshot::Sender<Result<PositionResponse, ApiError>>,
    },
    Simulate {
        req: OrderRequest,
        respond: oneshot::Sender<Result<OrderResponse, ApiError>>,
    },
    Place {
        req: OrderRequest,
        /// Caller-supplied operation id; required for committing executions.
        key: String,
        respond: oneshot::Sender<Result<OrderResponse, ApiError>>,
    },
    Pause {
        paused: bool,
        respond: oneshot::Sender<Result<MandateStatusResponse, ApiError>>,
    },
    Close(oneshot::Sender<Result<CloseResponse, ApiError>>),
    Reset(oneshot::Sender<Result<ResetResponse, ApiError>>),
    Shutdown,
}

pub struct SessionManager {
    sessions: Arc<Mutex<HashMap<String, SessionHandle>>>,
    config: Arc<SessionConfig>,
    artifacts: Arc<ArtifactSet>,
    /// Fail-closed gate: false when any required artifact is missing or does
    /// not match its pinned hash. No session may be created while false.
    provenance_ready: bool,
}

impl SessionManager {
    pub fn new(config: SessionConfig, artifacts: Arc<ArtifactSet>) -> Self {
        let provenance_ready = artifacts.all_verified();
        Self {
            sessions: Arc::new(Mutex::new(HashMap::new())),
            config: Arc::new(config),
            artifacts,
            provenance_ready,
        }
    }

    pub fn max_sessions(&self) -> usize {
        self.config.max_sessions
    }

    pub fn provenance_ready(&self) -> bool {
        self.provenance_ready
    }

    pub fn health(&self) -> HealthDto {
        self.sweep();
        let sessions = self.sessions.lock().expect("session map poisoned").len();
        HealthDto {
            // "ok" reflects execution readiness, not merely that the process
            // answered. A degraded process still serves /health for diagnosis.
            ok: self.provenance_ready,
            execution_ready: self.provenance_ready,
            service: "tetherline-sandbox",
            execution: ExecutionDto::read(),
            versions: ArtifactSet::versions(),
            fixture: ArtifactSet::fixture(),
            artifacts: self.artifacts.artifacts.clone(),
            sessions,
            max_sessions: self.config.max_sessions,
        }
    }

    /// Build one VM at startup so missing artifacts fail before binding.
    pub fn probe(&self) -> Result<(), ApiError> {
        build_session(&self.artifacts, Preset::Default).map(|_| ())
    }

    pub async fn create(&self, preset: Preset) -> Result<SessionResponse, ApiError> {
        if !self.provenance_ready {
            return Err(ApiError::provenance_invalid());
        }
        self.sweep();
        let (tx, rx) = std::sync::mpsc::channel();
        let (ready_tx, ready_rx) = oneshot::channel();

        // Reserve the slot and the random identifier atomically. This caps
        // concurrent setups under load and guarantees identifiers are never
        // reused for a live session.
        let meta = {
            let mut sessions = self.sessions.lock().expect("session map poisoned");
            if sessions.len() >= self.config.max_sessions {
                return Err(ApiError::too_many_sessions());
            }
            let id = {
                let mut attempts = 0;
                loop {
                    let candidate = random_session_id()?;
                    if !sessions.contains_key(&candidate) {
                        break candidate;
                    }
                    attempts += 1;
                    if attempts >= SESSION_ID_MAX_ATTEMPTS {
                        return Err(ApiError::internal("could not allocate a unique session id"));
                    }
                }
            };
            let meta = SessionMeta {
                id: id.clone(),
                preset,
                created_at_unix: unix_now(),
                ttl_seconds: self.config.ttl_seconds,
                ttl: self.config.ttl,
                max_places: self.config.max_places,
                max_simulates: self.config.max_simulates,
                max_resets: self.config.max_resets,
                idempotency_capacity: self.config.idempotency_capacity,
            };
            sessions.insert(
                id,
                SessionHandle {
                    tx,
                    last_active: Arc::new(Mutex::new(Instant::now())),
                },
            );
            meta
        };

        let artifacts = Arc::clone(&self.artifacts);
        let worker_meta = meta.clone();
        if let Err(error) = thread::Builder::new()
            .name("tetherline-session".to_string())
            .spawn(move || worker_loop(rx, ready_tx, worker_meta, artifacts))
        {
            self.remove(&meta.id);
            return Err(ApiError::internal(format!(
                "session thread spawn failed: {error}"
            )));
        }

        let result = match tokio::time::timeout(SETUP_TIMEOUT, ready_rx).await {
            Ok(Ok(result)) => result,
            Ok(Err(_)) => {
                self.remove(&meta.id);
                return Err(ApiError::internal(
                    "session worker exited before reporting readiness",
                ));
            }
            Err(_) => {
                self.remove(&meta.id);
                return Err(ApiError::unavailable(
                    "session creation timed out while loading the LiteSVM fixture",
                ));
            }
        };
        match result {
            Ok(response) => Ok(response),
            Err(error) => {
                self.remove(&meta.id);
                Err(error)
            }
        }
    }

    pub async fn limits(&self, id: &str) -> Result<LimitsResponse, ApiError> {
        self.request(id, Command::Limits).await
    }

    pub async fn margin(&self, id: &str) -> Result<MarginResponse, ApiError> {
        self.request(id, Command::Margin).await
    }

    pub async fn position(
        &self,
        id: &str,
        asset_id: Option<u32>,
    ) -> Result<PositionResponse, ApiError> {
        self.request(id, |respond| Command::Position { asset_id, respond })
            .await
    }

    pub async fn simulate(&self, id: &str, req: OrderRequest) -> Result<OrderResponse, ApiError> {
        self.request(id, |respond| Command::Simulate { req, respond })
            .await
    }

    pub async fn place(
        &self,
        id: &str,
        req: OrderRequest,
        key: String,
    ) -> Result<OrderResponse, ApiError> {
        self.request(id, |respond| Command::Place { req, key, respond })
            .await
    }

    pub async fn pause(&self, id: &str) -> Result<MandateStatusResponse, ApiError> {
        self.set_paused(id, true).await
    }

    pub async fn resume(&self, id: &str) -> Result<MandateStatusResponse, ApiError> {
        self.set_paused(id, false).await
    }

    async fn set_paused(&self, id: &str, paused: bool) -> Result<MandateStatusResponse, ApiError> {
        self.request(id, |respond| Command::Pause { paused, respond })
            .await
    }

    pub async fn close(&self, id: &str) -> Result<CloseResponse, ApiError> {
        let response = self.request(id, Command::Close).await?;
        self.remove(id);
        Ok(response)
    }

    pub async fn reset(&self, id: &str) -> Result<ResetResponse, ApiError> {
        self.request(id, Command::Reset).await
    }

    fn sweep(&self) {
        let mut sessions = self.sessions.lock().expect("session map poisoned");
        let ttl = self.config.ttl;
        let expired: Vec<String> = sessions
            .iter()
            .filter(|(_, handle)| {
                handle
                    .last_active
                    .lock()
                    .expect("last-active poisoned")
                    .elapsed()
                    > ttl
            })
            .map(|(id, _)| id.clone())
            .collect();
        for id in expired {
            if let Some(handle) = sessions.remove(&id) {
                let _ = handle.tx.send(Command::Shutdown);
            }
        }
    }

    fn handle(&self, id: &str) -> Result<std::sync::mpsc::Sender<Command>, ApiError> {
        self.sweep();
        let mut sessions = self.sessions.lock().expect("session map poisoned");
        let Some(existing) = sessions.get(id) else {
            return Err(ApiError::session_not_found(id));
        };
        let expired = existing
            .last_active
            .lock()
            .expect("last-active poisoned")
            .elapsed()
            > self.config.ttl;
        if expired {
            if let Some(handle) = sessions.remove(id) {
                let _ = handle.tx.send(Command::Shutdown);
            }
            return Err(ApiError::session_expired(id));
        }
        let (tx, last_active) = {
            let handle = sessions.get(id).expect("session checked above");
            (handle.tx.clone(), Arc::clone(&handle.last_active))
        };
        drop(sessions);
        *last_active.lock().expect("last-active poisoned") = Instant::now();
        Ok(tx)
    }

    fn remove(&self, id: &str) {
        if let Some(handle) = self
            .sessions
            .lock()
            .expect("session map poisoned")
            .remove(id)
        {
            let _ = handle.tx.send(Command::Shutdown);
        }
    }

    async fn request<T>(
        &self,
        id: &str,
        make: impl FnOnce(oneshot::Sender<Result<T, ApiError>>) -> Command,
    ) -> Result<T, ApiError>
    where
        T: Send + 'static,
    {
        let tx = self.handle(id)?;
        let (response_tx, response_rx) = oneshot::channel();
        if tx.send(make(response_tx)).is_err() {
            self.remove(id);
            return Err(ApiError::session_expired(id));
        }
        match tokio::time::timeout(RESPONSE_TIMEOUT, response_rx).await {
            Ok(Ok(result)) => result,
            Ok(Err(_)) => {
                self.remove(id);
                Err(ApiError::session_expired(id))
            }
            Err(_) => Err(ApiError::timeout()),
        }
    }
}

fn worker_loop(
    rx: std::sync::mpsc::Receiver<Command>,
    ready: oneshot::Sender<Result<SessionResponse, ApiError>>,
    meta: SessionMeta,
    artifacts: Arc<ArtifactSet>,
) {
    let mut harness = match build_session(&artifacts, meta.preset) {
        Ok(harness) => harness,
        Err(error) => {
            let _ = ready.send(Err(error));
            return;
        }
    };
    let initial = match snapshot(&mut harness, &meta) {
        Ok(snapshot) => snapshot,
        Err(error) => {
            let _ = ready.send(Err(error));
            return;
        }
    };
    if ready.send(Ok(initial)).is_err() {
        return;
    }

    let mut places = 0u64;
    let mut simulations = 0u64;
    let mut resets = 0u64;
    let mut ledger = OperationLedger::new(meta.idempotency_capacity);
    loop {
        let command = match rx.recv_timeout(meta.ttl) {
            Ok(command) => command,
            Err(_) => break,
        };
        match command {
            Command::Limits(respond) => {
                let result = Ok(execution::limits_response(&meta.id, &harness));
                let _ = respond.send(result);
            }
            Command::Margin(respond) => {
                let margin = harness.margin();
                let result: Result<MarginResponse, ApiError> = Ok(MarginResponse {
                    ok: true,
                    session_id: meta.id.clone(),
                    execution: ExecutionDto::read(),
                    margin: execution::margin_dto(&margin),
                });
                let _ = respond.send(result);
            }
            Command::Position { asset_id, respond } => {
                let asset_id = asset_id.unwrap_or_else(|| harness.mandate().asset_id);
                let position = harness.position(asset_id);
                let result: Result<PositionResponse, ApiError> = Ok(PositionResponse {
                    ok: true,
                    session_id: meta.id.clone(),
                    execution: ExecutionDto::read(),
                    position: execution::position_dto(&position),
                });
                let _ = respond.send(result);
            }
            Command::Simulate { req, respond } => {
                if simulations >= meta.max_simulates {
                    let _ = respond.send(Err(ApiError::rate_limited(
                        "simulation limit reached for this session",
                    )));
                    continue;
                }
                simulations += 1;
                let result = execution::simulate_order(&mut harness, &meta.id, &req);
                let _ = respond.send(result);
            }
            Command::Place { req, key, respond } => {
                let fingerprint = req.fingerprint();
                match ledger.begin(&key, &fingerprint) {
                    Ok(Begin::Replay(response)) => {
                        // The authoritative outcome already exists: replay it
                        // without executing again or consuming the place budget.
                        let _ = respond.send(Ok(*response));
                    }
                    Ok(Begin::Fresh) => {
                        if places >= meta.max_places {
                            // Nothing executed, so the key must stay reusable.
                            ledger.abandon(&key);
                            let _ = respond.send(Err(ApiError::rate_limited(
                                "place_order limit reached for this session",
                            )));
                            continue;
                        }
                        places += 1;
                        match execution::place_order(&mut harness, &meta.id, &req) {
                            Ok(response) => {
                                // Committed/rejected is authoritative: keep it in
                                // the ledger even if the HTTP response is lost.
                                ledger.complete(&key, response.clone());
                                let _ = respond.send(Ok(response));
                            }
                            Err(error) => {
                                ledger.abandon(&key);
                                let _ = respond.send(Err(error));
                            }
                        }
                    }
                    Err(error) => {
                        let _ = respond.send(Err(error));
                    }
                }
            }
            Command::Pause { paused, respond } => {
                let result = execution::set_paused(&mut harness, &meta.id, paused);
                let _ = respond.send(result);
            }
            Command::Close(respond) => match execution::close_session(&mut harness, &meta.id) {
                Ok(response) => {
                    let _ = respond.send(Ok(response));
                    break;
                }
                Err(error) => {
                    let _ = respond.send(Err(error));
                }
            },
            Command::Reset(respond) => {
                if resets >= meta.max_resets {
                    let _ = respond.send(Err(ApiError::rate_limited(
                        "reset limit reached for this session",
                    )));
                    continue;
                }
                resets += 1;
                match build_session(&artifacts, meta.preset) {
                    Ok(new_harness) => {
                        harness = new_harness;
                        // A rebuild invalidates every stored outcome: replaying
                        // an old result would describe state that no longer
                        // exists. Operation ids start fresh after a reset.
                        ledger.clear();
                        // places/simulations deliberately survive reset: resetting
                        // them would let a client bypass the per-session limits.
                        let result = snapshot(&mut harness, &meta).map(|snapshot| ResetResponse {
                            ok: true,
                            reset: true,
                            session: snapshot.session,
                            limits: snapshot.limits,
                            margin: snapshot.margin,
                            position: snapshot.position,
                        });
                        let _ = respond.send(result);
                    }
                    Err(error) => {
                        let _ = respond.send(Err(error));
                    }
                }
            }
            Command::Shutdown => break,
        }
    }
}

fn build_session(artifacts: &ArtifactSet, preset: Preset) -> Result<Harness, ApiError> {
    std::panic::catch_unwind(AssertUnwindSafe(|| build_session_inner(artifacts, preset)))
        .map_err(|_| ApiError::internal("LiteSVM fixture setup panicked"))?
}

fn build_session_inner(artifacts: &ArtifactSet, preset: Preset) -> Result<Harness, ApiError> {
    let mut harness = setup_with_owner_and_paths("taker0", artifacts.program_paths.clone())
        .ok_or_else(|| ApiError::unavailable("Rise protocol artifacts are unavailable"))?;
    harness.delegate_to_guard();
    let mut open = default_open_args(&harness);
    if preset == Preset::RiskBreach {
        open.max_maintenance_margin_quote_lots = 1;
    }
    harness.open_mandate(&open);
    harness.prime_market();
    Ok(harness)
}

fn snapshot(harness: &mut Harness, meta: &SessionMeta) -> Result<SessionResponse, ApiError> {
    let mandate = harness.mandate();
    let margin = harness.margin();
    let position = harness.position(mandate.asset_id);
    let limits = execution::limits_response(&meta.id, harness);
    let market = MarketDto {
        symbol: harness.market.symbol.clone(),
        asset_id: mandate.asset_id,
        orderbook: harness.orderbook.to_string(),
        quote_decimals: harness.quote_decimals(),
        default_bid_price_ticks: harness.price_ticks(100_500.0).to_string(),
        default_ask_price_ticks: harness.price_ticks(99_500.0).to_string(),
    };
    let session = SessionInfoDto {
        session_id: meta.id.clone(),
        preset: meta.preset,
        execution: ExecutionDto::read(),
        owner: harness.owner_key().to_string(),
        agent: harness.agent.to_string(),
        trader_account: harness.trader_key().to_string(),
        mandate: harness.mandate_key().to_string(),
        guard: harness.guard_key().to_string(),
        orderbook: harness.orderbook.to_string(),
        market,
        ttl_seconds: meta.ttl_seconds,
        created_at_unix: meta.created_at_unix,
    };
    Ok(SessionResponse {
        ok: true,
        session,
        limits,
        margin: MarginResponse {
            ok: true,
            session_id: meta.id.clone(),
            execution: ExecutionDto::read(),
            margin: execution::margin_dto(&margin),
        },
        position: PositionResponse {
            ok: true,
            session_id: meta.id.clone(),
            execution: ExecutionDto::read(),
            position: execution::position_dto(&position),
        },
    })
}

fn unix_now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

#[cfg(test)]
mod tests {
    use std::collections::HashSet;

    #[test]
    fn session_ids_are_256_bit_random_hex() {
        let mut seen = HashSet::new();
        for _ in 0..64 {
            let id = super::random_session_id().expect("csprng must be available");
            let raw = id.strip_prefix("s-").expect("session id prefix");
            assert_eq!(raw.len(), super::SESSION_ID_BYTES * 2);
            assert!(raw.chars().all(|c| c.is_ascii_hexdigit()));
            assert!(seen.insert(id), "duplicate session identifier");
        }
    }
}
