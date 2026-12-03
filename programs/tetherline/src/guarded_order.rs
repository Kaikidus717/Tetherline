//! `guarded_order`: the only route through which the agent can trade.
//!
//! Order of operations follows the spec:
//! 1. signer / mandate / market / program checks
//! 2. pre-CPI order and session limits
//! 3. PRE `ViewMargin` (plus per-asset position when v3 guardrails need it)
//! 4. delegated market-order CPI signed by the guard PDA
//! 5. matching-engine return data copied/decoded immediately
//! 6. POST `ViewMargin`
//! 7. always-on rules + risk-reducing exception
//! 8. counters commit

use crate::bounds::{
    MarginSnapshot, OrderLimits, check_order_limits, check_position, evaluate_margin,
};
use phoenix_rise::ix::hawkeye::ViewMarginReturn;
use pinocchio::account_info::AccountInfo;
use pinocchio::sysvars::{Sysvar, clock::Clock};
use pinocchio::{ProgramResult, msg};
use tetherline_interface::args::GuardedOrderArgs;
use tetherline_interface::error_codes;

use crate::context::{self, GuardedAccounts};
use crate::error;
use crate::phoenix;
use crate::state;

pub fn process(accounts: &[AccountInfo], args: GuardedOrderArgs) -> ProgramResult {
    let ctx = GuardedAccounts::parse(
        accounts,
        args.global_trader_index_count,
        args.active_trader_buffer_count,
    )?;
    let mandate = state::load(ctx.mandate)?;

    // ---- 1. signer, status, market and program checks ----
    context::require_signer(ctx.agent)?;
    if mandate.agent != context::to_sol(ctx.agent.key()) {
        return Err(error::fail_code(error_codes::WRONG_AGENT, "AGENT"));
    }
    if mandate.is_paused() {
        return Err(error::fail_code(error_codes::PAUSED, "PAUSED"));
    }
    let clock = Clock::get()?;
    if clock.slot > mandate.expires_at_slot {
        return Err(error::fail(
            error_codes::EXPIRED,
            "EXPIRED",
            clock.slot as i128,
            mandate.expires_at_slot as i128,
        ));
    }

    context::check_sol_key(
        ctx.trader_account,
        &mandate.trader_account,
        error_codes::TRADER_MISMATCH,
        "TRADER_ACCOUNT",
    )?;
    context::check_sol_key(
        ctx.orderbook,
        &mandate.orderbook,
        error_codes::ORDERBOOK_MISMATCH,
        "ORDERBOOK",
    )?;
    ctx.validate()?;
    phoenix::verify_guard(&ctx, mandate.guard_bump)?;

    context::require_writable(ctx.mandate, "MANDATE_WRITABLE")?;
    context::require_writable(ctx.guard, "GUARD_WRITABLE")?;
    context::require_writable(ctx.trader_account, "TRADER_WRITABLE")?;
    context::require_writable(ctx.global_config, "GLOBAL_CONFIG_WRITABLE")?;
    context::require_writable(ctx.perp_asset_map, "PERP_ASSET_MAP_WRITABLE")?;
    context::require_writable(ctx.orderbook, "ORDERBOOK_WRITABLE")?;
    context::require_writable(ctx.spline_collection, "SPLINE_WRITABLE")?;

    // ---- 2. pre-CPI order and session limits ----
    let order = OrderLimits {
        side: args.side,
        num_base_lots: args.num_base_lots,
        price_in_ticks: args.price_in_ticks,
        last_valid_slot: args.last_valid_slot,
        min_base_lots_to_fill: args.min_base_lots_to_fill,
    };
    check_order_limits(&mandate, &order, clock.slot).map_err(error::breach)?;

    // ---- 3. PRE margin (copied before the next CPI) ----
    let pre_margin = phoenix::view_margin(&ctx)?;
    let pre_snapshot = margin_snapshot(&pre_margin);

    let needs_position = !mandate.skips_position_view();
    let pre_base_lots = if needs_position {
        phoenix::view_asset(&ctx, mandate.asset_id)?.base_lots
    } else {
        0
    };

    // ---- 4. delegated market order, signed by the guard PDA ----
    let response = phoenix::place_market_order_delegated(
        &ctx,
        &args,
        mandate.reduce_only != 0,
        mandate.guard_bump,
    )?;

    // ---- 5. V5: IOC market orders must not leave a resting remainder ----
    if response.num_base_lots_posted != 0 || response.num_quote_lots_posted != 0 {
        return Err(error::fail(
            error_codes::RESTING_REMAINDER,
            "RESTING_REMAINDER",
            response
                .num_base_lots_posted
                .saturating_add(response.num_quote_lots_posted) as i128,
            0,
        ));
    }

    // ---- 6. POST margin ----
    let post_margin = phoenix::view_margin(&ctx)?;
    let post_snapshot = margin_snapshot(&post_margin);

    // ---- 7. always-on rules + risk-reducing unwind exception ----
    let outcome =
        evaluate_margin(&pre_snapshot, &post_snapshot, &mandate).map_err(error::breach)?;

    if needs_position {
        let delta_base = response.num_base_lots_out as i128 - response.num_base_lots_in as i128;
        let post_base_i128 = pre_base_lots as i128 + delta_base;
        if post_base_i128 < i64::MIN as i128 || post_base_i128 > i64::MAX as i128 {
            return Err(error::fail_code(error_codes::MATH_OVERFLOW, "POSITION"));
        }
        check_position(&mandate, pre_base_lots, post_base_i128 as i64).map_err(error::breach)?;
    }

    // ---- 8. counters commit (only after every rule passes) ----
    let mut updated = mandate;
    updated.orders_used = mandate
        .orders_used
        .checked_add(1)
        .ok_or_else(|| error::fail_code(error_codes::MATH_OVERFLOW, "ORDERS_USED"))?;
    updated.last_order_slot = clock.slot;
    state::store(ctx.mandate, &updated)?;

    msg!(&format!(
        "TETHERLINE_OK side={} size={} price={} base_in={} base_out={} quote_in={} quote_out={} pre_collateral={} post_collateral={} pre_free={} post_free={} pre_maint={} post_maint={} liquidatable={} drop={} risk_reducing={} state_exception={} orders_used={} last_slot={}",
        args.side as u8,
        args.num_base_lots,
        args.price_in_ticks,
        response.num_base_lots_in,
        response.num_base_lots_out,
        response.num_quote_lots_in,
        response.num_quote_lots_out,
        pre_snapshot.collateral_quote_lots,
        post_snapshot.collateral_quote_lots,
        pre_snapshot.free_collateral_quote_lots,
        post_snapshot.free_collateral_quote_lots,
        pre_snapshot.maintenance_margin_quote_lots,
        post_snapshot.maintenance_margin_quote_lots,
        post_margin.is_liquidatable,
        outcome.collateral_drop,
        outcome.risk_reducing as u8,
        outcome.state_exception as u8,
        updated.orders_used,
        updated.last_order_slot,
    ));
    Ok(())
}

fn margin_snapshot(margin: &ViewMarginReturn) -> MarginSnapshot {
    MarginSnapshot {
        collateral_quote_lots: margin.collateral_quote_lots,
        free_collateral_quote_lots: margin.free_collateral_quote_lots,
        maintenance_margin_quote_lots: margin.maintenance_margin_quote_lots,
        is_liquidatable: margin.is_liquidatable != 0,
    }
}
