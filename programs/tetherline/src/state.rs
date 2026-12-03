//! Mandate account serialization helpers.

pub use tetherline_interface::state::*;

use borsh::{BorshDeserialize, BorshSerialize};
use pinocchio::ProgramResult;
use pinocchio::account_info::AccountInfo;
use pinocchio::program_error::ProgramError;

/// Load and verify a mandate account owned by this program.
pub fn load(account: &AccountInfo) -> Result<Mandate, ProgramError> {
    if !account.is_owned_by(&crate::ID) {
        return Err(ProgramError::InvalidAccountOwner);
    }
    let data = account.try_borrow_data()?;
    if data.len() != MANDATE_SPACE {
        return Err(ProgramError::InvalidAccountData);
    }
    let mandate = Mandate::try_from_slice(&data).map_err(|_| ProgramError::InvalidAccountData)?;
    if mandate.disc != MANDATE_DISC {
        return Err(ProgramError::InvalidAccountData);
    }
    Ok(mandate)
}

/// Serialize a mandate back into its account.
pub fn store(account: &AccountInfo, mandate: &Mandate) -> ProgramResult {
    if !account.is_owned_by(&crate::ID) {
        return Err(ProgramError::InvalidAccountOwner);
    }
    let mut data = account.try_borrow_mut_data()?;
    if data.len() != MANDATE_SPACE {
        return Err(ProgramError::InvalidAccountData);
    }
    mandate
        .serialize(&mut &mut data[..])
        .map_err(|_| ProgramError::InvalidAccountData)
}
