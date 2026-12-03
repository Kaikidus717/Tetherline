//! Structured TETHERLINE errors and rule logs.

use pinocchio::msg;
use pinocchio::program_error::ProgramError;
use tetherline_interface::bounds::Breach;

/// Log `TETHERLINE_<RULE> actual=... limit=...` and return the rule's code.
pub fn fail(code: u32, label: &str, actual: i128, limit: i128) -> ProgramError {
    msg!(&format!("TETHERLINE_{label} actual={actual} limit={limit}"));
    ProgramError::Custom(code)
}

/// Log a breach exactly as the SDK/MCP decoder expects it.
pub fn breach(b: Breach) -> ProgramError {
    fail(b.rule.error_code(), b.rule.label(), b.actual, b.limit)
}

/// Log a named failure without numeric bounds.
pub fn fail_code(code: u32, label: &str) -> ProgramError {
    fail(code, label, 0, 0)
}
