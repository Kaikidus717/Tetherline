//! Instruction builders for the TETHERLINE program.
//!
//! Account orders mirror `programs/tetherline/src/context.rs` exactly.

use borsh::BorshSerialize;
use phoenix_rise_ix::HAWKEYE_PROGRAM_ID;
use phoenix_rise_ix::constants::{
    PHOENIX_GLOBAL_CONFIGURATION, PHOENIX_LOG_AUTHORITY, PHOENIX_PROGRAM_ID, SYSTEM_PROGRAM_ID,
};
use solana_instruction::{AccountMeta, Instruction};
use solana_pubkey::Pubkey;
use tetherline_interface::args::{GuardedOrderArgs, OpenMandateArgs, UpdateMandateArgs};
use tetherline_interface::{PROGRAM_ID, pda, tags};

/// Why an instruction could not be built.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum BuildError {
    TooManyArenas,
}

fn with_args<T: BorshSerialize>(tag: u64, args: &T) -> Vec<u8> {
    let mut data = tag.to_le_bytes().to_vec();
    args.serialize(&mut data)
        .expect("Borsh serialization into Vec cannot fail");
    data
}

/// `open_mandate`.
pub fn build_open_mandate_ix(
    owner: Pubkey,
    trader_account: Pubkey,
    orderbook: Pubkey,
    args: &OpenMandateArgs,
) -> Instruction {
    let (mandate, _) = pda::mandate_address(&trader_account);
    let (guard, _) = pda::guard_address(&trader_account);
    Instruction {
        program_id: PROGRAM_ID,
        accounts: vec![
            AccountMeta::new(owner, true),
            AccountMeta::new_readonly(trader_account, false),
            AccountMeta::new_readonly(orderbook, false),
            AccountMeta::new(mandate, false),
            AccountMeta::new(guard, false),
            AccountMeta::new_readonly(SYSTEM_PROGRAM_ID, false),
        ],
        data: with_args(tags::OPEN_MANDATE, args),
    }
}

/// `update_mandate`.
pub fn build_update_mandate_ix(
    owner: Pubkey,
    mandate: Pubkey,
    args: &UpdateMandateArgs,
) -> Instruction {
    Instruction {
        program_id: PROGRAM_ID,
        accounts: vec![
            AccountMeta::new_readonly(owner, true),
            AccountMeta::new(mandate, false),
        ],
        data: with_args(tags::UPDATE_MANDATE, args),
    }
}

/// `guarded_order`.
///
/// The GTI/ATB count fields are set from the supplied slices, so callers cannot
/// accidentally serialize counts that disagree with the account list.
pub fn build_guarded_order_ix(
    agent: Pubkey,
    trader_account: Pubkey,
    perp_asset_map: Pubkey,
    orderbook: Pubkey,
    global_trader_index: &[Pubkey],
    active_trader_buffer: &[Pubkey],
    args: &GuardedOrderArgs,
) -> Result<Instruction, BuildError> {
    if global_trader_index.len() > u8::MAX as usize || active_trader_buffer.len() > u8::MAX as usize
    {
        return Err(BuildError::TooManyArenas);
    }
    let (mandate, _) = pda::mandate_address(&trader_account);
    let (guard, _) = pda::guard_address(&trader_account);
    let (spline, _) = pda::spline_collection_address(&orderbook);

    let mut args = args.clone();
    args.global_trader_index_count = global_trader_index.len() as u8;
    args.active_trader_buffer_count = active_trader_buffer.len() as u8;

    let mut accounts = vec![
        AccountMeta::new_readonly(agent, true),
        AccountMeta::new(mandate, false),
        AccountMeta::new(guard, false),
        AccountMeta::new(trader_account, false),
        AccountMeta::new_readonly(*PHOENIX_PROGRAM_ID, false),
        AccountMeta::new_readonly(*PHOENIX_LOG_AUTHORITY, false),
        AccountMeta::new(*PHOENIX_GLOBAL_CONFIGURATION, false),
        AccountMeta::new(perp_asset_map, false),
        AccountMeta::new(orderbook, false),
        AccountMeta::new(spline, false),
        AccountMeta::new_readonly(HAWKEYE_PROGRAM_ID, false),
    ];
    // The perp asset map address is a global Phoenix account; the caller supplies
    // it as `perp_asset_map` above.

    for account in global_trader_index {
        accounts.push(AccountMeta::new(*account, false));
    }
    for account in active_trader_buffer {
        accounts.push(AccountMeta::new(*account, false));
    }

    Ok(Instruction {
        program_id: PROGRAM_ID,
        accounts,
        data: with_args(tags::GUARDED_ORDER, &args),
    })
}

/// `close_mandate`.
pub fn build_close_mandate_ix(
    owner: Pubkey,
    mandate: Pubkey,
    trader_account: Pubkey,
) -> Instruction {
    Instruction {
        program_id: PROGRAM_ID,
        accounts: vec![
            AccountMeta::new(owner, true),
            AccountMeta::new(mandate, false),
            AccountMeta::new(trader_account, false),
            AccountMeta::new_readonly(*PHOENIX_PROGRAM_ID, false),
            AccountMeta::new_readonly(*PHOENIX_LOG_AUTHORITY, false),
            AccountMeta::new_readonly(*PHOENIX_GLOBAL_CONFIGURATION, false),
        ],
        data: tags::CLOSE_MANDATE.to_le_bytes().to_vec(),
    }
}
