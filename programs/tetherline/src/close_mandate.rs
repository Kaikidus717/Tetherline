//! `close_mandate`: atomically reset Phoenix's position authority to the owner,
//! then close the mandate account and refund rent.

use pinocchio::account_info::AccountInfo;
use pinocchio::{ProgramResult, msg};
use tetherline_interface::error_codes;

use crate::context::{self, CloseAccounts};
use crate::error;
use crate::{phoenix, state, system};

pub fn process(accounts: &[AccountInfo]) -> ProgramResult {
    let ctx = CloseAccounts::parse(accounts)?;
    ctx.validate_programs()?;

    context::require_signer(ctx.owner)?;
    context::require_writable(ctx.owner, "OWNER_WRITABLE")?;
    context::require_writable(ctx.mandate, "MANDATE_WRITABLE")?;
    context::require_writable(ctx.trader_account, "TRADER_WRITABLE")?;

    let mandate = state::load(ctx.mandate)?;
    if mandate.owner != context::to_sol(ctx.owner.key()) {
        return Err(error::fail_code(error_codes::UNAUTHORIZED, "OWNER_ONLY"));
    }
    if mandate.trader_account != context::to_sol(ctx.trader_account.key()) {
        return Err(error::fail_code(
            error_codes::TRADER_MISMATCH,
            "CLOSE_TRADER",
        ));
    }

    // Same transaction, same instruction: revoke the guard's delegation first.
    // If this CPI fails, the mandate stays open.
    phoenix::delegate_to_owner(&ctx)?;

    // No data borrow is alive here; safe to close.
    system::close_program_account(ctx.mandate, ctx.owner)?;

    msg!(&format!(
        "TETHERLINE_CLOSE owner={} trader={}",
        mandate.owner, mandate.trader_account
    ));
    Ok(())
}
