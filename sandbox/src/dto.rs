//! Typed HTTP request/response payloads.
//!
//! On-chain quantities are serialized as decimal strings so TypeScript can
//! parse them with `BigInt` without losing precision.

use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Preset {
    #[default]
    Default,
    RiskBreach,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CreateSessionRequest {
    #[serde(default)]
    pub preset: Preset,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SideDto {
    Bid,
    Ask,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct OrderRequest {
    pub side: SideDto,
    #[serde(deserialize_with = "de_u64")]
    pub num_base_lots: u64,
    #[serde(deserialize_with = "de_u64")]
    pub price_in_ticks: u64,
    #[serde(default, deserialize_with = "de_opt_u64")]
    pub last_valid_slot: Option<u64>,
    #[serde(default, deserialize_with = "de_opt_u64")]
    pub match_limit: Option<u64>,
    #[serde(default, deserialize_with = "de_opt_u64")]
    pub min_base_lots_to_fill: Option<u64>,
}

/// A u64 sent either as a JSON number or a decimal string.
///
/// Responses serialize every on-chain quantity as a decimal string so
/// TypeScript can parse it with `BigInt`; requests accept both shapes so a
/// caller can round-trip a `defaultBidPriceTicks` value without conversion.
#[derive(Deserialize)]
#[serde(untagged)]
enum U64Value {
    Number(u64),
    String(String),
}

impl OrderRequest {
    /// Canonical fingerprint of the fields that determine execution semantics.
    ///
    /// Defaults match `execution.rs` (`None` becomes 0), so `null` and an
    /// explicit `0` fingerprint identically. This value is stored in the
    /// idempotency ledger: the same operation id may only ever replay the exact
    /// same intended order.
    pub fn fingerprint(&self) -> String {
        let side = match self.side {
            SideDto::Bid => "bid",
            SideDto::Ask => "ask",
        };
        format!(
            "{side}|{}|{}|{}|{}|{}",
            self.num_base_lots,
            self.price_in_ticks,
            self.last_valid_slot.unwrap_or(0),
            self.match_limit.unwrap_or(0),
            self.min_base_lots_to_fill.unwrap_or(0),
        )
    }
}

impl U64Value {
    fn into_u64(self) -> Result<u64, String> {
        match self {
            Self::Number(value) => Ok(value),
            Self::String(value) => value
                .parse::<u64>()
                .map_err(|error| format!("invalid u64 string {value:?}: {error}")),
        }
    }
}

fn de_u64<'de, D>(deserializer: D) -> Result<u64, D::Error>
where
    D: serde::Deserializer<'de>,
{
    U64Value::deserialize(deserializer)?
        .into_u64()
        .map_err(serde::de::Error::custom)
}

fn de_opt_u64<'de, D>(deserializer: D) -> Result<Option<u64>, D::Error>
where
    D: serde::Deserializer<'de>,
{
    Option::<U64Value>::deserialize(deserializer)?
        .map(U64Value::into_u64)
        .transpose()
        .map_err(serde::de::Error::custom)
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OrderEchoDto {
    pub side: &'static str,
    pub num_base_lots: u64,
    pub price_in_ticks: u64,
    pub last_valid_slot: u64,
    pub match_limit: u64,
    pub min_base_lots_to_fill: u64,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExecutionDto {
    /// Always `litesvm`; this service never executes on a live cluster.
    pub mode: &'static str,
    /// Always false; no mainnet/devnet venue access.
    pub live: bool,
    /// `read`, `simulated`, `executed`, or `rejected`.
    pub outcome: &'static str,
    pub simulated: bool,
    pub committed: bool,
    pub signature: Option<String>,
    pub compute_units: Option<String>,
}

impl ExecutionDto {
    pub fn read() -> Self {
        Self {
            mode: "litesvm",
            live: false,
            outcome: "read",
            simulated: false,
            committed: false,
            signature: None,
            compute_units: None,
        }
    }

    pub fn simulated(signature: Option<String>, compute_units: Option<u64>) -> Self {
        Self {
            mode: "litesvm",
            live: false,
            outcome: "simulated",
            simulated: true,
            committed: false,
            signature,
            compute_units: compute_units.map(|value| value.to_string()),
        }
    }

    pub fn executed(signature: String, compute_units: u64) -> Self {
        Self {
            mode: "litesvm",
            live: false,
            outcome: "executed",
            simulated: false,
            committed: true,
            signature: Some(signature),
            compute_units: Some(compute_units.to_string()),
        }
    }

    pub fn rejected(signature: Option<String>, compute_units: Option<u64>) -> Self {
        Self {
            mode: "litesvm",
            live: false,
            outcome: "rejected",
            simulated: false,
            committed: false,
            signature,
            compute_units: compute_units.map(|value| value.to_string()),
        }
    }
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MarketDto {
    pub symbol: String,
    pub asset_id: u32,
    pub orderbook: String,
    pub quote_decimals: u8,
    pub default_bid_price_ticks: String,
    pub default_ask_price_ticks: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionInfoDto {
    pub session_id: String,
    pub preset: Preset,
    pub execution: ExecutionDto,
    pub owner: String,
    pub agent: String,
    pub trader_account: String,
    pub mandate: String,
    pub guard: String,
    pub orderbook: String,
    pub market: MarketDto,
    pub ttl_seconds: u64,
    pub created_at_unix: u64,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MandateDto {
    pub owner: String,
    pub agent: String,
    pub trader_account: String,
    pub orderbook: String,
    pub asset_id: u32,
    pub paused: bool,
    pub expires_at_slot: String,
    pub max_base_lots_per_order: String,
    pub max_buy_price_ticks: String,
    pub min_sell_price_ticks: String,
    pub min_slots_between_orders: String,
    pub max_orders_total: String,
    pub orders_used: String,
    pub last_order_slot: String,
    pub min_free_collateral_quote_lots: String,
    pub min_collateral_quote_lots: String,
    pub max_maintenance_margin_quote_lots: String,
    pub max_collateral_drop_quote_lots: String,
    pub max_net_exposure_base_lots: String,
    pub reduce_only: bool,
    pub allow_flip: bool,
    pub bump: u8,
    pub guard_bump: u8,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MarginDto {
    pub position_count: u16,
    pub risk_state: u8,
    pub risk_tier: u8,
    pub is_liquidatable: bool,
    pub collateral_quote_lots: String,
    pub effective_collateral_quote_lots: String,
    pub free_collateral_quote_lots: String,
    pub withdrawable_collateral_quote_lots: String,
    pub initial_margin_quote_lots: String,
    pub maintenance_margin_quote_lots: String,
    pub cancel_margin_quote_lots: String,
    pub backstop_margin_quote_lots: String,
    pub high_risk_margin_quote_lots: String,
    pub unrealized_pnl_quote_lots: String,
    pub discounted_unrealized_pnl_quote_lots: String,
    pub unsettled_funding_quote_lots: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PositionDto {
    pub asset_id: u32,
    pub has_position_or_orders: bool,
    pub risk_state: u8,
    pub risk_tier: u8,
    pub base_lots: String,
    pub virtual_quote_lots: String,
    pub mark_price_ticks: String,
    pub entry_price_quote_lots_per_base_lot: String,
    pub position_value_quote_lots: String,
    pub unrealized_pnl_quote_lots: String,
    pub discounted_unrealized_pnl_quote_lots: String,
    pub unsettled_funding_quote_lots: String,
    pub initial_margin_quote_lots: String,
    pub maintenance_margin_quote_lots: String,
    pub cancel_margin_quote_lots: String,
    pub backstop_margin_quote_lots: String,
    pub high_risk_margin_quote_lots: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FillDto {
    pub side: &'static str,
    pub size: String,
    pub price: String,
    pub base_in: String,
    pub base_out: String,
    pub quote_in: String,
    pub quote_out: String,
    pub pre_collateral: String,
    pub post_collateral: String,
    pub pre_free: String,
    pub post_free: String,
    pub pre_maint: String,
    pub post_maint: String,
    pub liquidatable: bool,
    pub drop: String,
    pub risk_reducing: bool,
    pub state_exception: bool,
    pub orders_used: String,
    pub last_slot: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RefusalDto {
    pub code: Option<u32>,
    pub name: String,
    pub rule: Option<String>,
    pub actual: Option<String>,
    pub limit: Option<String>,
    pub suggestion: String,
    pub message: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StateDto {
    /// Actual trader-account bytes before vs. after the request.
    pub trader_bytes_unchanged: bool,
    /// Actual mandate-account bytes before vs. after the request.
    pub mandate_bytes_unchanged: bool,
    /// Hawkeye per-asset position snapshot before vs. after the request.
    pub position_unchanged: bool,
    /// Full Hawkeye margin snapshot before vs. after the request.
    pub margin_unchanged: bool,
    /// `orders_used` and `last_order_slot` before vs. after the request.
    pub mandate_counters_unchanged: bool,
    pub orders_used_before: String,
    pub orders_used_after: String,
    pub last_order_slot_before: String,
    pub last_order_slot_after: String,
    pub paused: bool,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LimitsResponse {
    pub ok: bool,
    pub session_id: String,
    pub execution: ExecutionDto,
    pub mandate: MandateDto,
    pub current_slot: String,
    pub expired: bool,
    pub paused: bool,
    pub remaining_orders: Option<String>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MarginResponse {
    pub ok: bool,
    pub session_id: String,
    pub execution: ExecutionDto,
    pub margin: MarginDto,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PositionResponse {
    pub ok: bool,
    pub session_id: String,
    pub execution: ExecutionDto,
    pub position: PositionDto,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OrderResponse {
    pub ok: bool,
    pub session_id: String,
    pub execution: ExecutionDto,
    pub accepted: bool,
    pub order: OrderEchoDto,
    pub pre: MarginDto,
    pub post: MarginDto,
    /// Predicted POST position for `/simulate`; `None` for `/place`.
    pub post_position: Option<PositionDto>,
    pub fill: Option<FillDto>,
    pub refusal: Option<RefusalDto>,
    /// Present when the transaction outcome is known but fill details could not
    /// be parsed from the program logs. The outcome itself stays authoritative.
    pub warning: Option<String>,
    pub state: StateDto,
    pub logs: Vec<String>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionResponse {
    pub ok: bool,
    pub session: SessionInfoDto,
    pub limits: LimitsResponse,
    pub margin: MarginResponse,
    pub position: PositionResponse,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MandateStatusResponse {
    pub ok: bool,
    pub session_id: String,
    pub execution: ExecutionDto,
    pub paused: bool,
    pub mandate: MandateDto,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CloseResponse {
    pub ok: bool,
    pub session_id: String,
    pub execution: ExecutionDto,
    pub closed: bool,
    pub owner: String,
    pub trader_account: String,
    /// Mandate snapshot captured immediately before the close transaction.
    pub mandate: MandateDto,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ResetResponse {
    pub ok: bool,
    pub reset: bool,
    pub session: SessionInfoDto,
    pub limits: LimitsResponse,
    pub margin: MarginResponse,
    pub position: PositionResponse,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ArtifactInfoDto {
    pub name: String,
    pub program_id: String,
    pub file: String,
    pub bytes: u64,
    pub sha256: String,
    pub expected_sha256: String,
    pub matches_expected: bool,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FixtureInfoDto {
    pub name: String,
    pub source: String,
    pub commit: String,
    pub sha256: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VersionsDto {
    pub solana_cli: String,
    pub cargo_build_sbf: String,
    pub rustc: String,
    pub cargo: String,
    pub phoenix_rise: String,
    pub litesvm: String,
    pub sandbox: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HealthDto {
    /// Execution readiness: true only when every required artifact exists and
    /// matches its pinned hash. A degraded process still answers /health with
    /// `ok = false` and `executionReady = false` for diagnosis.
    pub ok: bool,
    pub execution_ready: bool,
    pub service: &'static str,
    pub execution: ExecutionDto,
    pub versions: VersionsDto,
    pub fixture: FixtureInfoDto,
    pub artifacts: Vec<ArtifactInfoDto>,
    pub sessions: usize,
    pub max_sessions: usize,
}
