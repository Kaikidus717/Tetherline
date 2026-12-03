//! `open_mandate`: derive and verify the trader PDA, initialize the mandate,
//! and fund a guard PDA that will sign delegated Phoenix orders.

use crate::bounds::validate_config;
use pinocchio::account_info::AccountInfo;
use pinocchio::instruction::Signer;
use pinocchio::sysvars::{Sysvar, clock::Clock, rent::Rent};
use pinocchio::{ProgramResult, msg};
use tetherline_interface::args::OpenMandateArgs;
use tetherline_interface::error_codes;
use tetherline_interface::pda;
use tetherline_interface::state::{
    MANDATE_DISC, MANDATE_SEED, MANDATE_SPACE, MANDATE_VERSION, Mandate,
};

use crate::context::{self, OpenAccounts};
use crate::error;
use crate::state;
use crate::system;

pub fn process(accounts: &[AccountInfo], args: OpenMandateArgs) -> ProgramResult {
    let ctx = OpenAccounts::parse(accounts)?;
    ctx.validate_programs()?;

    context::require_signer(ctx.owner)?;
    context::require_writable(ctx.owner, "OWNER_WRITABLE")?;
    context::require_writable(ctx.mandate, "MANDATE_WRITABLE")?;
    context::require_writable(ctx.guard, "GUARD_WRITABLE")?;

    // The mandate PDA must be fresh (System-owned, empty). Pre-funded lamports
    // are fine; the prefund-safe create path uses them.
    let system_id = system::system_program_id_bytes();
    if !ctx.mandate.data_is_empty() || !ctx.mandate.is_owned_by(&system_id) {
        return Err(error::fail_code(
            error_codes::MANDATE_ALREADY_INITIALIZED,
            "MANDATE_STATE",
        ));
    }

    let owner_key = context::to_sol(ctx.owner.key());
    let trader_key = context::to_sol(ctx.trader_account.key());

    // Owner must derive the Phoenix trader account from its own wallet and the
    // supplied portfolio/subaccount indexes.
    let (expected_trader, _) =
        pda::phoenix_trader_address(&owner_key, args.portfolio_index, args.subaccount_index);
    if ctx.trader_account.key() != &expected_trader.to_bytes() {
        return Err(error::fail_code(
            error_codes::TRADER_MISMATCH,
            "TRADER_DERIVATION",
        ));
    }
    context::validate_trader_account(ctx.trader_account)?;

    // Mandate and guard PDAs are keyed by the trader account.
    let (expected_mandate, bump) = pda::mandate_address(&trader_key);
    if ctx.mandate.key() != &expected_mandate.to_bytes() {
        return Err(error::fail_code(error_codes::INVALID_PDA, "MANDATE_PDA"));
    }
    let (expected_guard, guard_bump) = pda::guard_address(&trader_key);
    if ctx.guard.key() != &expected_guard.to_bytes() {
        return Err(error::fail_code(error_codes::INVALID_PDA, "GUARD_PDA"));
    }

    // The orderbook must be the one the owner named, and its header supplies the
    // asset id used by the v3 per-asset position view.
    if ctx.orderbook.key() != &args.orderbook.to_bytes() {
        return Err(error::fail_code(
            error_codes::ORDERBOOK_MISMATCH,
            "ORDERBOOK_ARG",
        ));
    }
    let asset_id = context::read_orderbook_asset_id(ctx.orderbook)?;

    let now = Clock::get()?.slot;
    let mandate = Mandate {
        disc: MANDATE_DISC,
        version: MANDATE_VERSION,
        owner: owner_key,
        agent: args.agent,
        trader_account: trader_key,
        orderbook: args.orderbook,
        asset_id,
        paused: 0,
        expires_at_slot: args.expires_at_slot,
        max_base_lots_per_order: args.max_base_lots_per_order,
        max_buy_price_ticks: args.max_buy_price_ticks,
        min_sell_price_ticks: args.min_sell_price_ticks,
        min_slots_between_orders: args.min_slots_between_orders,
        max_orders_total: args.max_orders_total,
        orders_used: 0,
        last_order_slot: 0,
        min_free_collateral_quote_lots: args.min_free_collateral_quote_lots,
        min_collateral_quote_lots: args.min_collateral_quote_lots,
        max_maintenance_margin_quote_lots: args.max_maintenance_margin_quote_lots,
        max_collateral_drop_quote_lots: args.max_collateral_drop_quote_lots,
        max_net_exposure_base_lots: args.max_net_exposure_base_lots,
        reduce_only: args.reduce_only,
        allow_flip: args.allow_flip,
        bump,
        guard_bump,
    };
    validate_config(&mandate, now, true).map_err(error::breach)?;

    let rent = Rent::get()?;
    let mandate_rent = rent.minimum_balance(MANDATE_SPACE);
    let guard_rent = rent.minimum_balance(0);
    let funding_needed = mandate_rent
        .saturating_sub(ctx.mandate.lamports())
        .saturating_add(guard_rent.saturating_sub(ctx.guard.lamports()));
    if ctx.owner.lamports() < funding_needed {
        return Err(error::fail(
            error_codes::MATH_OVERFLOW,
            "FUNDING",
            ctx.owner.lamports() as i128,
            funding_needed as i128,
        ));
    }

    let bump_seed = [bump];
    let signer_seeds = pinocchio::seeds!(MANDATE_SEED, trader_key.as_ref(), &bump_seed);
    let signers = [Signer::from(&signer_seeds)];
    system::create_program_account_allow_prefund(
        ctx.owner,
        ctx.mandate,
        mandate_rent,
        MANDATE_SPACE as u64,
        &crate::ID,
        &signers,
    )?;

    // Materialize the guard so Phoenix's writable permission account exists.
    if ctx.guard.lamports() < guard_rent {
        system::transfer(ctx.owner, ctx.guard, guard_rent - ctx.guard.lamports())?;
    }

    state::store(ctx.mandate, &mandate)?;

    msg!(&format!(
        "TETHERLINE_OPEN owner={} trader={} asset={} max_size={} buy_max={} sell_min={} expires={} max_orders={}",
        mandate.owner,
        mandate.trader_account,
        mandate.asset_id,
        mandate.max_base_lots_per_order,
        mandate.max_buy_price_ticks,
        mandate.min_sell_price_ticks,
        mandate.expires_at_slot,
        mandate.max_orders_total,
    ));
    Ok(())
}
