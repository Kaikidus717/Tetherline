//! TETHERLINE: risk-bounded delegated perpetuals execution on Phoenix.
//!
//! Pinocchio program. Phoenix instruction encodings come from `phoenix-rise`;
//! mandate state and pure rules come from `tetherline-interface`.

mod bounds;
mod close_mandate;
mod context;
mod error;
mod guarded_order;
mod open_mandate;
mod phoenix;
mod state;
mod system;
mod update_mandate;

use borsh::BorshDeserialize;
use pinocchio::account_info::AccountInfo;
use pinocchio::program_error::ProgramError;
use pinocchio::pubkey::Pubkey;
use pinocchio::{ProgramResult, entrypoint, msg};
use tetherline_interface::args::{GuardedOrderArgs, OpenMandateArgs, UpdateMandateArgs};
use tetherline_interface::tags;

pinocchio_pubkey::declare_id!("D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf");

entrypoint!(process_instruction);

#[inline(always)]
pub fn process_instruction(
    program_id: &Pubkey,
    accounts: &[AccountInfo],
    instruction_data: &[u8],
) -> ProgramResult {
    if program_id != &ID {
        msg!("tetherline: program id mismatch");
        return Err(ProgramError::IncorrectProgramId);
    }
    // The shared interface derives all PDAs with this constant; a mismatch would
    // silently point the SDK and the program at different mandate/guard accounts.
    if ID != tetherline_interface::PROGRAM_ID.to_bytes() {
        msg!("tetherline: program/interface id mismatch");
        return Err(ProgramError::IncorrectProgramId);
    }
    if instruction_data.len() < 8 {
        msg!("tetherline: missing instruction discriminator");
        return Err(ProgramError::Custom(
            tetherline_interface::error_codes::INVALID_INSTRUCTION,
        ));
    }

    let (tag_bytes, data) = instruction_data.split_at(8);
    let mut tag = [0u8; 8];
    tag.copy_from_slice(tag_bytes);
    let tag = u64::from_le_bytes(tag);

    match tag {
        tags::OPEN_MANDATE => {
            let args = parse::<OpenMandateArgs>(data, "open_mandate")?;
            open_mandate::process(accounts, args)
        }
        tags::UPDATE_MANDATE => {
            let args = parse::<UpdateMandateArgs>(data, "update_mandate")?;
            update_mandate::process(accounts, args)
        }
        tags::GUARDED_ORDER => {
            let args = parse::<GuardedOrderArgs>(data, "guarded_order")?;
            guarded_order::process(accounts, args)
        }
        tags::CLOSE_MANDATE => {
            if !data.is_empty() {
                msg!("tetherline: close_mandate takes no arguments");
                return Err(ProgramError::Custom(
                    tetherline_interface::error_codes::INVALID_INSTRUCTION,
                ));
            }
            close_mandate::process(accounts)
        }
        _ => {
            msg!("tetherline: unknown instruction discriminator");
            Err(ProgramError::Custom(
                tetherline_interface::error_codes::INVALID_INSTRUCTION,
            ))
        }
    }
}

fn parse<T: BorshDeserialize>(data: &[u8], label: &'static str) -> Result<T, ProgramError> {
    T::try_from_slice(data).map_err(|_| {
        msg!(&format!("tetherline: invalid {label} args"));
        ProgramError::Custom(tetherline_interface::error_codes::INVALID_INSTRUCTION)
    })
}
