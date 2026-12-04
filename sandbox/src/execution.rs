//! Real LiteSVM execution and state-proof mapping.

use std::collections::HashMap;

use litesvm::types::FailedTransactionMetadata;
use phoenix_rise_ix::hawkeye::{ViewAssetReturn, ViewMarginReturn};
use solana_instruction_error::InstructionError;
use solana_transaction_error::TransactionError;
use tetherline_interface::args::{GuardedOrderArgs, SideArg};
use tetherline_interface::state::Mandate;
use tetherline_litesvm::Harness;
use tetherline_sdk::{decode_error, decode_logs, decode_revert};

use crate::dto::{
    CloseResponse, ExecutionDto, FillDto, LimitsResponse, MandateDto, MandateStatusResponse,
    MarginDto, OrderEchoDto, OrderRequest, OrderResponse, PositionDto, RefusalDto, StateDto,
};
use crate::error::ApiError;

#[derive(Clone, Debug)]
pub struct PhysicalState {
    pub trader: Vec<u8>,
    pub mandate_bytes: Option<Vec<u8>>,
    pub margin: ViewMarginReturn,
    pub position: ViewAssetReturn,
    pub mandate: Mandate,
}

pub fn read_state(h: &mut Harness, asset_id: u32) -> PhysicalState {
    let mandate = h.mandate();
    let mandate_bytes = h.mandate_data();
    let trader = h.trader_data();
    let margin = h.margin();
    let position = h.position(asset_id);
    PhysicalState {
        trader,
        mandate_bytes,
        margin,
        position,
        mandate,
    }
}

pub fn order_args(req: &OrderRequest) -> GuardedOrderArgs {
    GuardedOrderArgs {
        side: match req.side {
            crate::dto::SideDto::Bid => SideArg::Bid,
            crate::dto::SideDto::Ask => SideArg::Ask,
        },
        num_base_lots: req.num_base_lots,
        price_in_ticks: req.price_in_ticks,
        last_valid_slot: req.last_valid_slot.unwrap_or(0),
        match_limit: req.match_limit.unwrap_or(0),
        min_base_lots_to_fill: req.min_base_lots_to_fill.unwrap_or(0),
        global_trader_index_count: 0,
        active_trader_buffer_count: 0,
    }
}

pub fn order_echo(req: &OrderRequest) -> OrderEchoDto {
    OrderEchoDto {
        side: side_name(req.side),
        num_base_lots: req.num_base_lots,
        price_in_ticks: req.price_in_ticks,
        last_valid_slot: req.last_valid_slot.unwrap_or(0),
        match_limit: req.match_limit.unwrap_or(0),
        min_base_lots_to_fill: req.min_base_lots_to_fill.unwrap_or(0),
    }
}

fn side_name(side: crate::dto::SideDto) -> &'static str {
    match side {
        crate::dto::SideDto::Bid => "bid",
        crate::dto::SideDto::Ask => "ask",
    }
}

pub fn mandate_dto(mandate: &Mandate) -> MandateDto {
    MandateDto {
        owner: mandate.owner.to_string(),
        agent: mandate.agent.to_string(),
        trader_account: mandate.trader_account.to_string(),
        orderbook: mandate.orderbook.to_string(),
        asset_id: mandate.asset_id,
        paused: mandate.is_paused(),
        expires_at_slot: mandate.expires_at_slot.to_string(),
        max_base_lots_per_order: mandate.max_base_lots_per_order.to_string(),
        max_buy_price_ticks: mandate.max_buy_price_ticks.to_string(),
        min_sell_price_ticks: mandate.min_sell_price_ticks.to_string(),
        min_slots_between_orders: mandate.min_slots_between_orders.to_string(),
        max_orders_total: mandate.max_orders_total.to_string(),
        orders_used: mandate.orders_used.to_string(),
        last_order_slot: mandate.last_order_slot.to_string(),
        min_free_collateral_quote_lots: mandate.min_free_collateral_quote_lots.to_string(),
        min_collateral_quote_lots: mandate.min_collateral_quote_lots.to_string(),
        max_maintenance_margin_quote_lots: mandate.max_maintenance_margin_quote_lots.to_string(),
        max_collateral_drop_quote_lots: mandate.max_collateral_drop_quote_lots.to_string(),
        max_net_exposure_base_lots: mandate.max_net_exposure_base_lots.to_string(),
        reduce_only: mandate.reduce_only != 0,
        allow_flip: mandate.allow_flip != 0,
        bump: mandate.bump,
        guard_bump: mandate.guard_bump,
    }
}

pub fn margin_dto(margin: &ViewMarginReturn) -> MarginDto {
    MarginDto {
        position_count: margin.position_count,
        risk_state: margin.risk_state,
        risk_tier: margin.risk_tier,
        is_liquidatable: margin.is_liquidatable != 0,
        collateral_quote_lots: margin.collateral_quote_lots.to_string(),
        effective_collateral_quote_lots: margin.effective_collateral_quote_lots.to_string(),
        free_collateral_quote_lots: margin.free_collateral_quote_lots.to_string(),
        withdrawable_collateral_quote_lots: margin.withdrawable_collateral_quote_lots.to_string(),
        initial_margin_quote_lots: margin.initial_margin_quote_lots.to_string(),
        maintenance_margin_quote_lots: margin.maintenance_margin_quote_lots.to_string(),
        cancel_margin_quote_lots: margin.cancel_margin_quote_lots.to_string(),
        backstop_margin_quote_lots: margin.backstop_margin_quote_lots.to_string(),
        high_risk_margin_quote_lots: margin.high_risk_margin_quote_lots.to_string(),
        unrealized_pnl_quote_lots: margin.unrealized_pnl_quote_lots.to_string(),
        discounted_unrealized_pnl_quote_lots: margin
            .discounted_unrealized_pnl_quote_lots
            .to_string(),
        unsettled_funding_quote_lots: margin.unsettled_funding_quote_lots.to_string(),
    }
}

pub fn position_dto(position: &ViewAssetReturn) -> PositionDto {
    PositionDto {
        asset_id: position.asset_id,
        has_position_or_orders: position.has_position_or_orders != 0,
        risk_state: position.risk_state,
        risk_tier: position.risk_tier,
        base_lots: position.base_lots.to_string(),
        virtual_quote_lots: position.virtual_quote_lots.to_string(),
        mark_price_ticks: position.mark_price_ticks.to_string(),
        entry_price_quote_lots_per_base_lot: position
            .entry_price_quote_lots_per_base_lot
            .to_string(),
        position_value_quote_lots: position.position_value_quote_lots.to_string(),
        unrealized_pnl_quote_lots: position.unrealized_pnl_quote_lots.to_string(),
        discounted_unrealized_pnl_quote_lots: position
            .discounted_unrealized_pnl_quote_lots
            .to_string(),
        unsettled_funding_quote_lots: position.unsettled_funding_quote_lots.to_string(),
        initial_margin_quote_lots: position.initial_margin_quote_lots.to_string(),
        maintenance_margin_quote_lots: position.maintenance_margin_quote_lots.to_string(),
        cancel_margin_quote_lots: position.cancel_margin_quote_lots.to_string(),
        backstop_margin_quote_lots: position.backstop_margin_quote_lots.to_string(),
        high_risk_margin_quote_lots: position.high_risk_margin_quote_lots.to_string(),
    }
}

pub fn limits_response(session_id: &str, h: &Harness) -> LimitsResponse {
    let mandate = h.mandate();
    let current_slot = h.current_slot();
    let remaining_orders = if mandate.max_orders_total == u64::MAX {
        None
    } else {
        Some(
            mandate
                .max_orders_total
                .saturating_sub(mandate.orders_used)
                .to_string(),
        )
    };
    LimitsResponse {
        ok: true,
        session_id: session_id.to_string(),
        execution: ExecutionDto::read(),
        expired: current_slot > mandate.expires_at_slot,
        paused: mandate.is_paused(),
        remaining_orders,
        current_slot: current_slot.to_string(),
        mandate: mandate_dto(&mandate),
    }
}

pub fn state_dto(before: &PhysicalState, after: &PhysicalState) -> StateDto {
    StateDto {
        trader_bytes_unchanged: before.trader == after.trader,
        mandate_bytes_unchanged: before.mandate_bytes == after.mandate_bytes,
        position_unchanged: before.position == after.position,
        margin_unchanged: before.margin == after.margin,
        mandate_counters_unchanged: before.mandate.orders_used == after.mandate.orders_used
            && before.mandate.last_order_slot == after.mandate.last_order_slot,
        orders_used_before: before.mandate.orders_used.to_string(),
        orders_used_after: after.mandate.orders_used.to_string(),
        last_order_slot_before: before.mandate.last_order_slot.to_string(),
        last_order_slot_after: after.mandate.last_order_slot.to_string(),
        paused: after.mandate.is_paused(),
    }
}

fn state_identical(before: &PhysicalState, after: &PhysicalState) -> bool {
    before.trader == after.trader
        && before.mandate_bytes == after.mandate_bytes
        && before.position == after.position
        && before.margin == after.margin
}

#[derive(Clone, Debug)]
struct OkLog {
    side: u8,
    size: String,
    price: String,
    base_in: String,
    base_out: String,
    quote_in: String,
    quote_out: String,
    pre_collateral: String,
    post_collateral: String,
    pre_free: String,
    post_free: String,
    pre_maint: String,
    post_maint: String,
    liquidatable: bool,
    drop: String,
    risk_reducing: bool,
    state_exception: bool,
    orders_used: String,
    last_slot: String,
}

fn parse_ok_log(logs: &[String]) -> Option<OkLog> {
    let line = logs.iter().find(|line| line.contains("TETHERLINE_OK"))?;
    let body = line.split("TETHERLINE_OK").nth(1)?.trim();
    let mut values = HashMap::new();
    for token in body.split_whitespace() {
        if let Some((key, value)) = token.split_once('=') {
            values.insert(key.to_string(), value.to_string());
        }
    }
    // Every field is required. A missing field yields `None` rather than a
    // fabricated "0": a fill we cannot read is reported as unavailable.
    let get = |key: &str| values.get(key).cloned();
    Some(OkLog {
        side: get("side")?.parse().ok()?,
        size: get("size")?,
        price: get("price")?,
        base_in: get("base_in")?,
        base_out: get("base_out")?,
        quote_in: get("quote_in")?,
        quote_out: get("quote_out")?,
        pre_collateral: get("pre_collateral")?,
        post_collateral: get("post_collateral")?,
        pre_free: get("pre_free")?,
        post_free: get("post_free")?,
        pre_maint: get("pre_maint")?,
        post_maint: get("post_maint")?,
        liquidatable: get("liquidatable")? != "0",
        drop: get("drop")?,
        risk_reducing: get("risk_reducing")? != "0",
        state_exception: get("state_exception")? != "0",
        orders_used: get("orders_used")?,
        last_slot: get("last_slot")?,
    })
}

/// Fill details are diagnostics; the transaction outcome is not. A committed
/// order whose success log is missing or malformed still reports as committed
/// with `fill = None` and an explicit warning.
fn fill_and_warning(logs: &[String], outcome: &str) -> (Option<FillDto>, Option<String>) {
    match parse_ok_log(logs) {
        Some(log) => (Some(fill_dto(log)), None),
        None => (
            None,
            Some(format!(
                "The transaction is {outcome} but the TETHERLINE_OK fill log could not be parsed; \
                 fill details are unavailable. Do not resubmit: the outcome above is authoritative."
            )),
        ),
    }
}

fn fill_dto(log: OkLog) -> FillDto {
    FillDto {
        side: if log.side == 0 { "bid" } else { "ask" },
        size: log.size,
        price: log.price,
        base_in: log.base_in,
        base_out: log.base_out,
        quote_in: log.quote_in,
        quote_out: log.quote_out,
        pre_collateral: log.pre_collateral,
        post_collateral: log.post_collateral,
        pre_free: log.pre_free,
        post_free: log.post_free,
        pre_maint: log.pre_maint,
        post_maint: log.post_maint,
        liquidatable: log.liquidatable,
        drop: log.drop,
        risk_reducing: log.risk_reducing,
        state_exception: log.state_exception,
        orders_used: log.orders_used,
        last_slot: log.last_slot,
    }
}

pub fn custom_code(error: &TransactionError) -> Option<u32> {
    match error {
        TransactionError::InstructionError(_, InstructionError::Custom(code)) => Some(*code),
        _ => None,
    }
}

pub fn refusal_from(error: &TransactionError, logs: &[String]) -> RefusalDto {
    let code = custom_code(error);
    let rule_log = decode_logs(logs).into_iter().next();
    let name = code
        .and_then(decode_error)
        .map(str::to_string)
        .or_else(|| {
            rule_log
                .as_ref()
                .map(|rule| format!("Tetherline{}", rule.rule))
        })
        .unwrap_or_else(|| "TetherlineRefused".to_string());
    let suggestion = decode_revert(code.unwrap_or(0), logs)
        .suggestion
        .to_string();
    let message = rule_log
        .as_ref()
        .map(|rule| {
            format!(
                "{} actual={} limit={}",
                rule.rule,
                rule.actual
                    .map(|value| value.to_string())
                    .unwrap_or_else(|| "?".to_string()),
                rule.limit
                    .map(|value| value.to_string())
                    .unwrap_or_else(|| "?".to_string())
            )
        })
        .unwrap_or_else(|| format!("{error:?}"));
    RefusalDto {
        code,
        name,
        rule: rule_log.as_ref().map(|rule| rule.rule.clone()),
        actual: rule_log
            .as_ref()
            .and_then(|rule| rule.actual.map(|value| value.to_string())),
        limit: rule_log
            .as_ref()
            .and_then(|rule| rule.limit.map(|value| value.to_string())),
        suggestion,
        message,
    }
}

pub fn place_order(
    h: &mut Harness,
    session_id: &str,
    req: &OrderRequest,
) -> Result<OrderResponse, ApiError> {
    let args = order_args(req);
    let asset_id = h.mandate().asset_id;
    let before = read_state(h, asset_id);
    let result = h.guarded_order(&args);
    let after = read_state(h, asset_id);

    match result {
        Ok(meta) => {
            let (fill, warning) = fill_and_warning(&meta.logs, "committed");
            Ok(OrderResponse {
                ok: true,
                session_id: session_id.to_string(),
                execution: ExecutionDto::executed(
                    meta.signature.to_string(),
                    meta.compute_units_consumed,
                ),
                accepted: true,
                order: order_echo(req),
                pre: margin_dto(&before.margin),
                post: margin_dto(&after.margin),
                post_position: None,
                fill,
                refusal: None,
                warning,
                state: state_dto(&before, &after),
                logs: meta.logs,
            })
        }
        Err(error) => Ok(rejected_order_response(
            session_id, req, before, after, error, false,
        )),
    }
}

pub fn simulate_order(
    h: &mut Harness,
    session_id: &str,
    req: &OrderRequest,
) -> Result<OrderResponse, ApiError> {
    let args = order_args(req);
    let asset_id = h.mandate().asset_id;
    let before = read_state(h, asset_id);
    let result = h.simulate_guarded_order(&args);
    let after = read_state(h, asset_id);

    if !state_identical(&before, &after) {
        return Err(ApiError::internal(
            "simulation mutated session state; refusing to report a preview",
        ));
    }

    match result {
        Ok(preview) => {
            let (fill, warning) = fill_and_warning(&preview.meta.logs, "simulated");
            Ok(OrderResponse {
                ok: true,
                session_id: session_id.to_string(),
                execution: ExecutionDto::simulated(
                    Some(preview.meta.signature.to_string()),
                    Some(preview.meta.compute_units_consumed),
                ),
                accepted: true,
                order: order_echo(req),
                pre: margin_dto(&before.margin),
                post: margin_dto(&preview.margin),
                post_position: Some(position_dto(&preview.position)),
                fill,
                refusal: None,
                warning,
                state: state_dto(&before, &after),
                logs: preview.meta.logs,
            })
        }
        Err(error) => Ok(rejected_order_response(
            session_id, req, before, after, error, true,
        )),
    }
}

fn rejected_order_response(
    session_id: &str,
    req: &OrderRequest,
    before: PhysicalState,
    after: PhysicalState,
    error: FailedTransactionMetadata,
    simulated: bool,
) -> OrderResponse {
    let execution = if simulated {
        ExecutionDto::simulated(
            Some(error.meta.signature.to_string()),
            Some(error.meta.compute_units_consumed),
        )
    } else {
        ExecutionDto::rejected(
            Some(error.meta.signature.to_string()),
            Some(error.meta.compute_units_consumed),
        )
    };
    OrderResponse {
        ok: false,
        session_id: session_id.to_string(),
        execution,
        accepted: false,
        order: order_echo(req),
        pre: margin_dto(&before.margin),
        post: margin_dto(&after.margin),
        post_position: None,
        fill: None,
        refusal: Some(refusal_from(&error.err, &error.meta.logs)),
        warning: None,
        state: state_dto(&before, &after),
        logs: error.meta.logs,
    }
}

pub fn set_paused(
    h: &mut Harness,
    session_id: &str,
    paused: bool,
) -> Result<MandateStatusResponse, ApiError> {
    let result = h.try_update_mandate(&tetherline_interface::args::UpdateMandateArgs {
        paused: Some(u8::from(paused)),
        ..Default::default()
    });
    match result {
        Ok(meta) => {
            let mandate = h.mandate();
            Ok(MandateStatusResponse {
                ok: true,
                session_id: session_id.to_string(),
                execution: ExecutionDto::executed(
                    meta.signature.to_string(),
                    meta.compute_units_consumed,
                ),
                paused: mandate.is_paused(),
                mandate: mandate_dto(&mandate),
            })
        }
        Err(error) => Err(ApiError::internal(format!(
            "update_mandate transaction failed: {:?}\n{}",
            error.err,
            error.meta.logs.join("\n")
        ))),
    }
}

pub fn close_session(h: &mut Harness, session_id: &str) -> Result<CloseResponse, ApiError> {
    let mandate = h.mandate();
    let owner = h.owner_key().to_string();
    let trader_account = h.trader_key().to_string();
    match h.try_close_mandate() {
        Ok(meta) => Ok(CloseResponse {
            ok: true,
            session_id: session_id.to_string(),
            execution: ExecutionDto::executed(
                meta.signature.to_string(),
                meta.compute_units_consumed,
            ),
            closed: true,
            owner,
            trader_account,
            mandate: mandate_dto(&mandate),
        }),
        Err(error) => Err(ApiError::internal(format!(
            "close_mandate transaction failed: {:?}\n{}",
            error.err,
            error.meta.logs.join("\n")
        ))),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const VALID_LOG: &str = "Program log: TETHERLINE_OK side=0 size=5 price=100500 \
base_in=0 base_out=5 quote_in=50267588 quote_out=0 pre_collateral=10000000000000 \
post_collateral=9999999982412 pre_free=5000000000000 post_free=4999999982412 \
pre_maint=1000 post_maint=2000 liquidatable=0 drop=17588 risk_reducing=0 \
state_exception=0 orders_used=1 last_slot=200";

    #[test]
    fn valid_success_log_yields_fill_and_no_warning() {
        let (fill, warning) = fill_and_warning(&[VALID_LOG.to_string()], "committed");
        let fill = fill.expect("valid log must parse");
        assert_eq!(fill.size, "5");
        assert_eq!(fill.price, "100500");
        assert_eq!(fill.drop, "17588");
        assert!(warning.is_none());
    }

    #[test]
    fn missing_success_log_keeps_outcome_and_warns() {
        let (fill, warning) = fill_and_warning(&[], "committed");
        assert!(fill.is_none(), "no fill may be fabricated");
        assert!(warning.is_some(), "unparsed fill must be surfaced");
    }

    #[test]
    fn malformed_success_log_keeps_outcome_and_warns() {
        let truncated = VALID_LOG.replace("price=100500 ", "");
        let (fill, warning) = fill_and_warning(&[truncated], "committed");
        assert!(fill.is_none());
        assert!(warning.is_some());
    }

    #[test]
    fn missing_required_field_is_unavailable_not_zero() {
        let without_drop = VALID_LOG.replace("drop=17588 ", "");
        let (fill, _) = fill_and_warning(&[without_drop], "committed");
        assert!(
            fill.is_none(),
            "a missing field must yield Unavailable, never a zero default"
        );
    }

    #[test]
    fn simulation_uses_the_same_unparsed_fill_contract() {
        let (fill, warning) = fill_and_warning(&[], "simulated");
        assert!(fill.is_none());
        assert!(warning.is_some());
    }
}
