//! Minimal System-program CPI helpers.
//!
//! `pinocchio-system` currently tracks Pinocchio 0.12, which conflicts with the
//! LiteSVM/solana-address version used by the Rise test harness. These two
//! instructions use the stable System-program ABI (bincode: u32 variant index
//! followed by fields), copied from `solana-system-interface`:
//!
//! * `CreateAccount` = 0, `Assign` = 1, `Transfer` = 2, `Allocate` = 8.
//!
//! Account creation uses Transfer + Allocate + Assign (the
//! "create account allow prefund" sequence), so a griefer cannot block
//! `open_mandate` by pre-funding the mandate PDA.

use phoenix_rise::ix::constants::SYSTEM_PROGRAM_ID;
use pinocchio::ProgramResult;
use pinocchio::account_info::AccountInfo;
use pinocchio::cpi::{slice_invoke, slice_invoke_signed};
use pinocchio::instruction::{AccountMeta, Instruction, Signer};
use pinocchio::msg;
use pinocchio::program_error::ProgramError;
use pinocchio::pubkey::{Pubkey, pubkey_eq};

const ASSIGN_VARIANT: u32 = 1;
const TRANSFER_VARIANT: u32 = 2;
const ALLOCATE_VARIANT: u32 = 8;

pub fn system_program_id_bytes() -> [u8; 32] {
    SYSTEM_PROGRAM_ID.to_bytes()
}

pub fn require_system_program(account: &AccountInfo) -> ProgramResult {
    if !pubkey_eq(account.key(), &system_program_id_bytes()) {
        msg!("tetherline: System program id mismatch");
        return Err(ProgramError::IncorrectProgramId);
    }
    Ok(())
}

/// Transfer lamports from a signer wallet to any writable account.
pub fn transfer(from: &AccountInfo, to: &AccountInfo, lamports: u64) -> ProgramResult {
    let system_id = SYSTEM_PROGRAM_ID.to_bytes();
    let mut data = [0u8; 12];
    data[..4].copy_from_slice(&TRANSFER_VARIANT.to_le_bytes());
    data[4..].copy_from_slice(&lamports.to_le_bytes());

    let metas = [
        AccountMeta::writable_signer(from.key()),
        AccountMeta::writable(to.key()),
    ];
    let ix = Instruction {
        program_id: &system_id,
        accounts: &metas,
        data: &data,
    };
    slice_invoke(&ix, &[from, to])
}

/// Allocate `space` bytes on a System-owned, signer PDA, then assign it to
/// `owner_program`. Lamports must already be present (rent-exempt).
pub fn allocate_and_assign(
    account: &AccountInfo,
    space: u64,
    owner_program: &Pubkey,
    signers: &[Signer<'_, '_>],
) -> ProgramResult {
    let system_id = SYSTEM_PROGRAM_ID.to_bytes();
    let mut allocate = [0u8; 12];
    allocate[..4].copy_from_slice(&ALLOCATE_VARIANT.to_le_bytes());
    allocate[4..].copy_from_slice(&space.to_le_bytes());
    let allocate_meta = [AccountMeta::writable_signer(account.key())];
    let allocate_ix = Instruction {
        program_id: &system_id,
        accounts: &allocate_meta,
        data: &allocate,
    };
    slice_invoke_signed(&allocate_ix, &[account], signers)?;

    let mut assign = [0u8; 36];
    assign[..4].copy_from_slice(&ASSIGN_VARIANT.to_le_bytes());
    assign[4..].copy_from_slice(owner_program);
    let assign_meta = [AccountMeta::writable_signer(account.key())];
    let assign_ix = Instruction {
        program_id: &system_id,
        accounts: &assign_meta,
        data: &assign,
    };
    slice_invoke_signed(&assign_ix, &[account], signers)
}

/// Transfer the missing lamports, allocate, and assign a program-owned PDA.
///
/// The caller must have validated that the account is currently System-owned
/// with no data (fresh or freshly closed).
pub fn create_program_account_allow_prefund(
    payer: &AccountInfo,
    account: &AccountInfo,
    rent_lamports: u64,
    space: u64,
    owner_program: &Pubkey,
    signers: &[Signer<'_, '_>],
) -> ProgramResult {
    let existing = account.lamports();
    if existing < rent_lamports {
        transfer(payer, account, rent_lamports - existing)?;
    }
    allocate_and_assign(account, space, owner_program, signers)
}

/// Close a program-owned account by moving all lamports to `destination`.
///
/// The caller must have dropped every data borrow before calling this.
pub fn close_program_account(account: &AccountInfo, destination: &AccountInfo) -> ProgramResult {
    let lamports = account.lamports();
    if lamports != 0 {
        {
            let mut source = account.try_borrow_mut_lamports()?;
            *source = 0;
        }
        {
            let mut dest = destination.try_borrow_mut_lamports()?;
            *dest = dest
                .checked_add(lamports)
                .ok_or(ProgramError::ArithmeticOverflow)?;
        }
    }
    account.close()
}
