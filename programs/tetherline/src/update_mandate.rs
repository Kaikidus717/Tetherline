//! `update_mandate`: owner-only limit changes, agent rotation, and pause.

use crate::bounds::validate_config;
use pinocchio::account_info::AccountInfo;
use pinocchio::sysvars::{Sysvar, clock::Clock};
use pinocchio::{ProgramResult, msg};
use tetherline_interface::args::UpdateMandateArgs;
use tetherline_interface::error_codes;

use crate::context::{self, UpdateAccounts};
use crate::error;
use crate::state;

pub fn process(accounts: &[AccountInfo], args: UpdateMandateArgs) -> ProgramResult {
    let ctx = UpdateAccounts::parse(accounts)?;
    context::require_signer(ctx.owner)?;
    context::require_writable(ctx.mandate, "MANDATE_WRITABLE")?;

    let mut mandate = state::load(ctx.mandate)?;
    if mandate.owner != context::to_sol(ctx.owner.key()) {
        return Err(error::fail_code(error_codes::UNAUTHORIZED, "OWNER_ONLY"));
    }

    if let Some(agent) = args.agent {
        mandate.agent = agent;
    }
    if let Some(paused) = args.paused {
        if paused > 1 {
            return Err(error::fail_code(error_codes::INVALID_CONFIG, "PAUSED_FLAG"));
        }
        mandate.paused = paused;
    }
    if let Some(value) = args.expires_at_slot {
        mandate.expires_at_slot = value;
    }
    if let Some(value) = args.max_base_lots_per_order {
        mandate.max_base_lots_per_order = value;
    }
    if let Some(value) = args.max_buy_price_ticks {
        mandate.max_buy_price_ticks = value;
    }
    if let Some(value) = args.min_sell_price_ticks {
        mandate.min_sell_price_ticks = value;
    }
    if let Some(value) = args.min_slots_between_orders {
        mandate.min_slots_between_orders = value;
    }
    if let Some(value) = args.max_orders_total {
        mandate.max_orders_total = value;
    }
    if let Some(value) = args.min_free_collateral_quote_lots {
        mandate.min_free_collateral_quote_lots = value;
    }
    if let Some(value) = args.min_collateral_quote_lots {
        mandate.min_collateral_quote_lots = value;
    }
    if let Some(value) = args.max_maintenance_margin_quote_lots {
        mandate.max_maintenance_margin_quote_lots = value;
    }
    if let Some(value) = args.max_collateral_drop_quote_lots {
        mandate.max_collateral_drop_quote_lots = value;
    }
    if let Some(value) = args.max_net_exposure_base_lots {
        mandate.max_net_exposure_base_lots = value;
    }
    if let Some(value) = args.reduce_only {
        if value > 1 {
            return Err(error::fail_code(
                error_codes::INVALID_CONFIG,
                "REDUCE_ONLY_FLAG",
            ));
        }
        mandate.reduce_only = value;
    }
    if let Some(value) = args.allow_flip {
        if value > 1 {
            return Err(error::fail_code(
                error_codes::INVALID_CONFIG,
                "ALLOW_FLIP_FLAG",
            ));
        }
        mandate.allow_flip = value;
    }

    let now = Clock::get()?.slot;
    validate_config(&mandate, now, false).map_err(error::breach)?;
    state::store(ctx.mandate, &mandate)?;

    msg!(&format!(
        "TETHERLINE_UPDATE paused={} max_size={} buy_max={} sell_min={} expires={} orders_used={}",
        mandate.paused,
        mandate.max_base_lots_per_order,
        mandate.max_buy_price_ticks,
        mandate.min_sell_price_ticks,
        mandate.expires_at_slot,
        mandate.orders_used,
    ));
    Ok(())
}
