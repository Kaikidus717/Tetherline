//! Phoenix / Hawkeye CPI plumbing.
//!
//! All instruction encodings and account orderings come from `phoenix-rise`
//! (the same crate the `rise-public` example programs use). Nothing here is a
//! hand-invented Phoenix layout.

use phoenix_rise::cpi as rise_cpi;
use phoenix_rise::ix;
use phoenix_rise::ix::cpi::hawkeye::ViewMargin;
use phoenix_rise::ix::cpi::phoenix::{PlaceMarketOrderDelegated, PlaceMarketOrderDelegatedArgs};
use phoenix_rise::ix::delegate_trader::{DelegateTraderParams, create_delegate_trader_ix};
use phoenix_rise::ix::hawkeye::{
    HAWKEYE_RETURN_VERSION, HawkeyeReturnData, HawkeyeTraderViewAccounts, ViewAssetReturn,
    ViewMarginReturn, create_hawkeye_view_margin_for_asset_ix, decode_hawkeye_return_data,
};
use phoenix_rise::ix::return_data::{
    MatchingEngineCPIResponse, decode_matching_engine_cpi_response,
};
use phoenix_rise::ix::types::{OrderFlags, SelfTradeBehavior, Side};
use pinocchio::ProgramResult;
use pinocchio::account_info::AccountInfo;
use pinocchio::cpi::get_return_data;
use pinocchio::instruction::{AccountMeta, Signer};
use pinocchio::program_error::ProgramError;
use tetherline_interface::args::{GuardedOrderArgs, SideArg};
use tetherline_interface::{error_codes, pda};

use crate::context::{CloseAccounts, GuardedAccounts, to_sol};
use crate::error;

/// Maximum accounts in any single TETHERLINE CPI (delegated order needs 11 +
/// GTI + ATB; the default fixture uses one of each).
pub const MAX_CPI_ACCOUNTS: usize = 24;

const VIEW_MARGIN_MAGIC: u64 = phoenix_rise::ix::sha2_const(b"return:phoenix_hawkeye_margin");

/// Read aggregate margin via `Hawkeye::ViewMargin` and validate magic/version.
pub fn view_margin(accounts: &GuardedAccounts) -> Result<ViewMarginReturn, ProgramError> {
    let view = ViewMargin {
        hawkeye_program: accounts.hawkeye_program,
        phoenix_program: accounts.phoenix_program,
        global_config: accounts.global_config,
        global_trader_index: accounts.global_trader_index,
        active_trader_buffer: accounts.active_trader_buffer,
        perp_asset_map: accounts.perp_asset_map,
        trader: accounts.trader_account,
    };
    let mut scratch = ix::cpi::CpiScratch::<MAX_CPI_ACCOUNTS, { ViewMargin::DATA_LEN }>::new(
        accounts.hawkeye_program,
    );

    let margin = view.invoke_and_decode(&mut scratch)?;
    if margin.version != HAWKEYE_RETURN_VERSION || margin.magic != VIEW_MARGIN_MAGIC {
        return Err(error::fail_code(
            error_codes::MISSING_RETURN_DATA,
            "VIEW_MARGIN_MAGIC",
        ));
    }
    Ok(margin)
}

/// Read the per-asset position via `Hawkeye::ViewMarginForAsset`.
///
/// Used only when a v3 position guardrail is enabled; it costs one extra CPI.
pub fn view_asset(
    accounts: &GuardedAccounts,
    asset_id: u32,
) -> Result<ViewAssetReturn, ProgramError> {
    let view_accounts = HawkeyeTraderViewAccounts {
        phoenix_program_id: to_sol(accounts.phoenix_program.key()),
        global_config: to_sol(accounts.global_config.key()),
        global_trader_index: accounts
            .global_trader_index
            .iter()
            .map(|account| to_sol(account.key()))
            .collect(),
        active_trader_buffer: accounts
            .active_trader_buffer
            .iter()
            .map(|account| to_sol(account.key()))
            .collect(),
        perp_asset_map: to_sol(accounts.perp_asset_map.key()),
        trader: to_sol(accounts.trader_account.key()),
    };
    let view_ix = create_hawkeye_view_margin_for_asset_ix(view_accounts, asset_id);

    let mut infos: Vec<&AccountInfo> = Vec::with_capacity(
        4 + accounts.global_trader_index.len() + accounts.active_trader_buffer.len(),
    );
    infos.push(accounts.phoenix_program);
    infos.push(accounts.global_config);
    infos.extend(accounts.global_trader_index.iter());
    infos.extend(accounts.active_trader_buffer.iter());
    infos.push(accounts.perp_asset_map);
    infos.push(accounts.trader_account);

    let mut metas: [AccountMeta; MAX_CPI_ACCOUNTS] =
        core::array::from_fn(|_| AccountMeta::readonly(accounts.hawkeye_program.key()));
    rise_cpi::invoke_instruction(&view_ix, accounts.hawkeye_program, &infos, &mut metas)?;

    let return_data = get_return_data()
        .ok_or_else(|| error::fail_code(error_codes::MISSING_RETURN_DATA, "VIEW_ASSET_MISSING"))?;
    if return_data.program_id() != accounts.hawkeye_program.key() {
        return Err(error::fail_code(
            error_codes::WRONG_RETURN_PROGRAM,
            "VIEW_ASSET_PROGRAM",
        ));
    }
    match decode_hawkeye_return_data(return_data.as_slice()) {
        Ok(HawkeyeReturnData::Asset(asset))
            if asset.version == HAWKEYE_RETURN_VERSION && asset.asset_id == asset_id =>
        {
            Ok(asset)
        }
        _ => Err(error::fail_code(
            error_codes::POSITION_READ_FAILED,
            "VIEW_ASSET_DECODE",
        )),
    }
}

/// Place a delegated IOC market order signed by the guard PDA.
///
/// Matching-engine return data is decoded immediately, before any other CPI.
pub fn place_market_order_delegated(
    accounts: &GuardedAccounts,
    args: &GuardedOrderArgs,
    reduce_only: bool,
    guard_bump: u8,
) -> Result<MatchingEngineCPIResponse, ProgramError> {
    let delegated = PlaceMarketOrderDelegated {
        phoenix_program: accounts.phoenix_program,
        log_authority: accounts.log_authority,
        global_config: accounts.global_config,
        trader_wallet: accounts.guard,
        permission_account: accounts.guard,
        trader_account: accounts.trader_account,
        perp_asset_map: accounts.perp_asset_map,
        global_trader_index: accounts.global_trader_index,
        active_trader_buffer: accounts.active_trader_buffer,
        orderbook: accounts.orderbook,
        spline_collection: accounts.spline_collection,
    };

    let side = match args.side {
        SideArg::Bid => Side::Bid,
        SideArg::Ask => Side::Ask,
    };
    let order_args = PlaceMarketOrderDelegatedArgs {
        side,
        price_in_ticks: Some(args.price_in_ticks),
        num_base_lots: args.num_base_lots,
        num_quote_lots: None,
        min_base_lots_to_fill: args.min_base_lots_to_fill,
        min_quote_lots_to_fill: 0,
        self_trade_behavior: SelfTradeBehavior::Abort,
        match_limit: if args.match_limit == 0 {
            None
        } else {
            Some(args.match_limit)
        },
        client_order_id: 0,
        last_valid_slot: if args.last_valid_slot == 0 {
            None
        } else {
            Some(args.last_valid_slot)
        },
        order_flags: if reduce_only {
            OrderFlags::ReduceOnly
        } else {
            OrderFlags::None
        },
        cancel_existing: false,
    };

    let bump = [guard_bump];
    let signer_seeds = pinocchio::seeds!(b"guard", accounts.trader_account.key().as_ref(), &bump);
    let signers = [Signer::from(&signer_seeds)];

    let mut scratch = ix::cpi::CpiScratch::<
        MAX_CPI_ACCOUNTS,
        { PlaceMarketOrderDelegated::MAX_DATA_LEN },
    >::new(accounts.phoenix_program);

    delegated.invoke_signed(order_args, &signers, &mut scratch)?;

    let return_data = get_return_data().ok_or_else(|| {
        error::fail_code(error_codes::MISSING_RETURN_DATA, "ORDER_RETURN_MISSING")
    })?;
    if return_data.program_id() != accounts.phoenix_program.key() {
        return Err(error::fail_code(
            error_codes::WRONG_RETURN_PROGRAM,
            "ORDER_RETURN_PROGRAM",
        ));
    }
    decode_matching_engine_cpi_response(return_data.as_slice())
        .map_err(|_| error::fail_code(error_codes::MISSING_RETURN_DATA, "ORDER_RETURN_DECODE"))
}

/// Reset the Phoenix position authority to the owner (used by `close_mandate`).
pub fn delegate_to_owner(accounts: &CloseAccounts) -> ProgramResult {
    let owner = to_sol(accounts.owner.key());
    let trader_account = to_sol(accounts.trader_account.key());
    let params = DelegateTraderParams::builder()
        .trader_wallet(owner)
        .trader_account(trader_account)
        .new_position_authority(owner)
        .build()
        .map_err(|_| error::fail_code(error_codes::CPI_FAILED, "DELEGATE_BUILD"))?;
    let delegate_ix = create_delegate_trader_ix(params)
        .map_err(|_| error::fail_code(error_codes::CPI_FAILED, "DELEGATE_IX"))?;

    let infos = [
        accounts.phoenix_program,
        accounts.log_authority,
        accounts.global_config,
        accounts.owner,
        accounts.trader_account,
        accounts.owner,
    ];
    let mut metas: [AccountMeta; 6] =
        core::array::from_fn(|_| AccountMeta::readonly(accounts.phoenix_program.key()));
    rise_cpi::invoke_instruction(&delegate_ix, accounts.phoenix_program, &infos, &mut metas)
}

/// Verify the guard PDA and return its stored bump.
pub fn verify_guard(accounts: &GuardedAccounts, guard_bump: u8) -> ProgramResult {
    let trader = to_sol(accounts.trader_account.key());
    let expected = pda::guard_address(&trader).0;
    if accounts.guard.key() != &expected.to_bytes() {
        return Err(error::fail_code(error_codes::GUARD_MISMATCH, "GUARD_PDA"));
    }
    let (_, derived_bump) = pda::guard_address(&trader);
    if derived_bump != guard_bump {
        return Err(error::fail_code(error_codes::GUARD_MISMATCH, "GUARD_BUMP"));
    }
    Ok(())
}
