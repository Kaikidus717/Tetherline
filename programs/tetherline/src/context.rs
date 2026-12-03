//! Account-list parsing and cross-cutting key/sign/writable checks.

use phoenix_rise::ix::constants::{
    PHOENIX_GLOBAL_CONFIGURATION, PHOENIX_LOG_AUTHORITY, PHOENIX_PROGRAM_ID,
};
use pinocchio::ProgramResult;
use pinocchio::account_info::AccountInfo;
use pinocchio::program_error::ProgramError;
use pinocchio::pubkey::{Pubkey, pubkey_eq};
use solana_pubkey::Pubkey as SolanaPubkey;
use tetherline_interface::{error_codes, pda};

use crate::error;
use crate::system;

/// Number of fixed accounts before the GTI/ATB tails in `guarded_order`.
pub const GUARDED_FIXED_ACCOUNTS: usize = 11;

/// Phoenix orderbook account discriminant: sha2_const("account:orderbook").
pub const ORDERBOOK_DISC: u64 = phoenix_rise::ix::sha2_const(b"account:orderbook");
/// Phoenix trader account discriminant: sha2_const("account:trader").
pub const TRADER_DISC: u64 = phoenix_rise::ix::sha2_const(b"account:trader");
/// Byte offset of `asset_id` in the Phoenix orderbook header.
const ORDERBOOK_ASSET_ID_OFFSET: usize = 32;

pub fn to_sol(key: &Pubkey) -> SolanaPubkey {
    SolanaPubkey::new_from_array(*key)
}

pub fn check_key(
    account: &AccountInfo,
    expected: &Pubkey,
    code: u32,
    label: &str,
) -> ProgramResult {
    if !pubkey_eq(account.key(), expected) {
        return Err(error::fail_code(code, label));
    }
    Ok(())
}

pub fn check_sol_key(
    account: &AccountInfo,
    expected: &SolanaPubkey,
    code: u32,
    label: &str,
) -> ProgramResult {
    let expected = expected.to_bytes();
    check_key(account, &expected, code, label)
}

pub fn check_phoenix_program(account: &AccountInfo) -> ProgramResult {
    check_sol_key(
        account,
        &PHOENIX_PROGRAM_ID,
        error_codes::WRONG_PROGRAM,
        "PHOENIX_PROGRAM",
    )
}

/// Verify an account is owned by the Phoenix program (not equal to it).
pub fn check_owned_by_phoenix(account: &AccountInfo, code: u32, label: &str) -> ProgramResult {
    let expected = PHOENIX_PROGRAM_ID.to_bytes();
    if !account.is_owned_by(&expected) {
        return Err(error::fail_code(code, label));
    }
    Ok(())
}

pub fn check_hawkeye_program(account: &AccountInfo) -> ProgramResult {
    check_sol_key(
        account,
        &phoenix_rise::ix::HAWKEYE_PROGRAM_ID,
        error_codes::WRONG_PROGRAM,
        "HAWKEYE_PROGRAM",
    )
}

pub fn check_log_authority(account: &AccountInfo) -> ProgramResult {
    check_sol_key(
        account,
        &PHOENIX_LOG_AUTHORITY,
        error_codes::WRONG_PROGRAM,
        "PHOENIX_LOG_AUTHORITY",
    )
}

pub fn check_global_config(account: &AccountInfo) -> ProgramResult {
    check_sol_key(
        account,
        &PHOENIX_GLOBAL_CONFIGURATION,
        error_codes::WRONG_PROGRAM,
        "PHOENIX_GLOBAL_CONFIGURATION",
    )
}

pub fn require_signer(account: &AccountInfo) -> ProgramResult {
    if !account.is_signer() {
        return Err(error::fail_code(
            error_codes::UNAUTHORIZED,
            "SIGNER_REQUIRED",
        ));
    }
    Ok(())
}

pub fn require_writable(account: &AccountInfo, label: &str) -> ProgramResult {
    if !account.is_writable() {
        return Err(error::fail_code(error_codes::ACCOUNT_MISMATCH, label));
    }
    Ok(())
}

/// Read and verify the asset id from a Phoenix orderbook header.
pub fn read_orderbook_asset_id(account: &AccountInfo) -> Result<u32, ProgramError> {
    check_owned_by_phoenix(
        account,
        error_codes::ORDERBOOK_NOT_PHOENIX,
        "ORDERBOOK_OWNER",
    )?;
    let data = account.try_borrow_data()?;
    if data.len() < ORDERBOOK_ASSET_ID_OFFSET + 4 {
        return Err(error::fail_code(
            error_codes::ORDERBOOK_NOT_PHOENIX,
            "ORDERBOOK_DATA",
        ));
    }
    if u64::from_le_bytes(data[..8].try_into().unwrap_or([0u8; 8])) != ORDERBOOK_DISC {
        return Err(error::fail_code(
            error_codes::ORDERBOOK_NOT_PHOENIX,
            "ORDERBOOK_DISC",
        ));
    }
    let asset_id = u32::from_le_bytes(
        data[ORDERBOOK_ASSET_ID_OFFSET..ORDERBOOK_ASSET_ID_OFFSET + 4]
            .try_into()
            .map_err(|_| ProgramError::InvalidAccountData)?,
    );
    Ok(asset_id)
}

/// Verify the passed trader account is a Phoenix trader account.
pub fn validate_trader_account(account: &AccountInfo) -> ProgramResult {
    check_owned_by_phoenix(account, error_codes::TRADER_NOT_PHOENIX, "TRADER_OWNER")?;
    let data = account.try_borrow_data()?;
    if data.len() < 8 || u64::from_le_bytes(data[..8].try_into().unwrap_or([0u8; 8])) != TRADER_DISC
    {
        return Err(error::fail_code(
            error_codes::TRADER_NOT_PHOENIX,
            "TRADER_DISC",
        ));
    }
    Ok(())
}

pub struct OpenAccounts<'a> {
    pub owner: &'a AccountInfo,
    pub trader_account: &'a AccountInfo,
    pub orderbook: &'a AccountInfo,
    pub mandate: &'a AccountInfo,
    pub guard: &'a AccountInfo,
    pub system_program: &'a AccountInfo,
}

impl<'a> OpenAccounts<'a> {
    pub fn parse(accounts: &'a [AccountInfo]) -> Result<Self, ProgramError> {
        if accounts.len() != 6 {
            return Err(error::fail_code(
                error_codes::ACCOUNT_MISMATCH,
                "OPEN_ACCOUNT_COUNT",
            ));
        }
        Ok(Self {
            owner: &accounts[0],
            trader_account: &accounts[1],
            orderbook: &accounts[2],
            mandate: &accounts[3],
            guard: &accounts[4],
            system_program: &accounts[5],
        })
    }

    pub fn validate_programs(&self) -> ProgramResult {
        system::require_system_program(self.system_program)
    }
}

pub struct UpdateAccounts<'a> {
    pub owner: &'a AccountInfo,
    pub mandate: &'a AccountInfo,
}

impl<'a> UpdateAccounts<'a> {
    pub fn parse(accounts: &'a [AccountInfo]) -> Result<Self, ProgramError> {
        if accounts.len() != 2 {
            return Err(error::fail_code(
                error_codes::ACCOUNT_MISMATCH,
                "UPDATE_ACCOUNT_COUNT",
            ));
        }
        Ok(Self {
            owner: &accounts[0],
            mandate: &accounts[1],
        })
    }
}

pub struct CloseAccounts<'a> {
    pub owner: &'a AccountInfo,
    pub mandate: &'a AccountInfo,
    pub trader_account: &'a AccountInfo,
    pub phoenix_program: &'a AccountInfo,
    pub log_authority: &'a AccountInfo,
    pub global_config: &'a AccountInfo,
}

impl<'a> CloseAccounts<'a> {
    pub fn parse(accounts: &'a [AccountInfo]) -> Result<Self, ProgramError> {
        if accounts.len() != 6 {
            return Err(error::fail_code(
                error_codes::ACCOUNT_MISMATCH,
                "CLOSE_ACCOUNT_COUNT",
            ));
        }
        Ok(Self {
            owner: &accounts[0],
            mandate: &accounts[1],
            trader_account: &accounts[2],
            phoenix_program: &accounts[3],
            log_authority: &accounts[4],
            global_config: &accounts[5],
        })
    }

    pub fn validate_programs(&self) -> ProgramResult {
        check_phoenix_program(self.phoenix_program)?;
        check_log_authority(self.log_authority)?;
        check_global_config(self.global_config)
    }
}

pub struct GuardedAccounts<'a> {
    pub agent: &'a AccountInfo,
    pub mandate: &'a AccountInfo,
    pub guard: &'a AccountInfo,
    pub trader_account: &'a AccountInfo,
    pub phoenix_program: &'a AccountInfo,
    pub log_authority: &'a AccountInfo,
    pub global_config: &'a AccountInfo,
    pub perp_asset_map: &'a AccountInfo,
    pub orderbook: &'a AccountInfo,
    pub spline_collection: &'a AccountInfo,
    pub hawkeye_program: &'a AccountInfo,
    pub global_trader_index: &'a [AccountInfo],
    pub active_trader_buffer: &'a [AccountInfo],
}

impl<'a> GuardedAccounts<'a> {
    pub fn parse(
        accounts: &'a [AccountInfo],
        global_trader_index_count: u8,
        active_trader_buffer_count: u8,
    ) -> Result<Self, ProgramError> {
        let gti_count = global_trader_index_count as usize;
        let atb_count = active_trader_buffer_count as usize;
        if gti_count == 0 || atb_count == 0 {
            return Err(error::fail_code(
                error_codes::ACCOUNT_MISMATCH,
                "PHOENIX_ARENAS",
            ));
        }
        let tail = gti_count
            .checked_add(atb_count)
            .ok_or(ProgramError::InvalidInstructionData)?;
        let expected = GUARDED_FIXED_ACCOUNTS
            .checked_add(tail)
            .ok_or(ProgramError::InvalidInstructionData)?;
        if accounts.len() != expected {
            return Err(error::fail_code(
                error_codes::ACCOUNT_MISMATCH,
                "GUARDED_ACCOUNT_COUNT",
            ));
        }
        let gti_start = GUARDED_FIXED_ACCOUNTS;
        let atb_start = gti_start + gti_count;
        Ok(Self {
            agent: &accounts[0],
            mandate: &accounts[1],
            guard: &accounts[2],
            trader_account: &accounts[3],
            phoenix_program: &accounts[4],
            log_authority: &accounts[5],
            global_config: &accounts[6],
            perp_asset_map: &accounts[7],
            orderbook: &accounts[8],
            spline_collection: &accounts[9],
            hawkeye_program: &accounts[10],
            global_trader_index: &accounts[gti_start..atb_start],
            active_trader_buffer: &accounts[atb_start..expected],
        })
    }

    /// Validate program ids, spline derivation, and the Phoenix arena headers.
    pub fn validate(&self) -> ProgramResult {
        check_phoenix_program(self.phoenix_program)?;
        check_hawkeye_program(self.hawkeye_program)?;
        check_log_authority(self.log_authority)?;
        check_global_config(self.global_config)?;

        let spline = pda::spline_collection_address(&to_sol(self.orderbook.key())).0;
        check_key(
            self.spline_collection,
            &spline.to_bytes(),
            error_codes::WRONG_SPLINE_COLLECTION,
            "SPLINE_COLLECTION",
        )?;

        let gti_header = pda::global_trader_index_header_address();
        check_key(
            &self.global_trader_index[0],
            &gti_header.to_bytes(),
            error_codes::WRONG_GLOBAL_TRADER_INDEX,
            "GLOBAL_TRADER_INDEX",
        )?;
        let atb_header = pda::active_trader_buffer_header_address();
        check_key(
            &self.active_trader_buffer[0],
            &atb_header.to_bytes(),
            error_codes::WRONG_ACTIVE_TRADER_BUFFER,
            "ACTIVE_TRADER_BUFFER",
        )?;

        for account in self.global_trader_index {
            require_writable(account, "GLOBAL_TRADER_INDEX")?;
        }
        for account in self.active_trader_buffer {
            require_writable(account, "ACTIVE_TRADER_BUFFER")?;
        }
        Ok(())
    }
}
