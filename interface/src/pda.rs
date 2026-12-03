//! PDA derivation helpers. Seeds are copied from `rise-public` / Phoenix docs.

use phoenix_rise_ix::constants::PHOENIX_PROGRAM_ID;
use solana_pubkey::Pubkey;

use crate::state::{GUARD_SEED, MANDATE_SEED};

fn phoenix_id() -> Pubkey {
    *PHOENIX_PROGRAM_ID
}

/// `["mandate", trader_account]` under the TETHERLINE program.
pub fn mandate_address(trader_account: &Pubkey) -> (Pubkey, u8) {
    Pubkey::find_program_address(&[MANDATE_SEED, trader_account.as_ref()], &crate::PROGRAM_ID)
}

/// `["guard", trader_account]` under the TETHERLINE program.
pub fn guard_address(trader_account: &Pubkey) -> (Pubkey, u8) {
    Pubkey::find_program_address(&[GUARD_SEED, trader_account.as_ref()], &crate::PROGRAM_ID)
}

/// Phoenix trader PDA: `["trader", authority, [portfolio_index, subaccount_index]]`.
///
/// Copied from `rise-public/rust/ix/src/flight/onboard_trader.rs`.
pub fn phoenix_trader_address(
    authority: &Pubkey,
    portfolio_index: u8,
    subaccount_index: u8,
) -> (Pubkey, u8) {
    let schema = [portfolio_index, subaccount_index];
    Pubkey::find_program_address(
        &[b"trader".as_ref(), authority.as_ref(), &schema],
        &phoenix_id(),
    )
}

/// Phoenix spline collection PDA: `["spline", market]`.
pub fn spline_collection_address(market: &Pubkey) -> (Pubkey, u8) {
    Pubkey::find_program_address(&[b"spline".as_ref(), market.as_ref()], &phoenix_id())
}

/// Index-0 global trader index header PDA.
pub fn global_trader_index_header_address() -> Pubkey {
    let index = 0u16.to_le_bytes();
    Pubkey::find_program_address(
        &[b"global_trader_index".as_ref(), index.as_ref()],
        &phoenix_id(),
    )
    .0
}

/// Index-0 active trader buffer header PDA.
pub fn active_trader_buffer_header_address() -> Pubkey {
    let index = 0u16.to_le_bytes();
    Pubkey::find_program_address(
        &[b"active_trader_buffer".as_ref(), index.as_ref()],
        &phoenix_id(),
    )
    .0
}
