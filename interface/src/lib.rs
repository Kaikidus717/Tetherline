//! Shared TETHERLINE types, account layout, PDAs, and pure rule logic.
//!
//! This crate is intentionally free of Pinocchio/Solana-program runtime code so
//! the same definitions can be used by the on-chain program, the SDK, and the
//! LiteSVM tests.

pub mod args;
pub mod bounds;
pub mod error_codes;
pub mod pda;
pub mod state;
pub mod tags;

pub use args::{GuardedOrderArgs, OpenMandateArgs, SideArg, UpdateMandateArgs};
pub use bounds::{Breach, MarginOutcome, MarginSnapshot, OrderLimits, Rule};
pub use state::{
    DISABLED_MAX, GUARD_SEED, MANDATE_DISC, MANDATE_SEED, MANDATE_SPACE, MANDATE_VERSION, Mandate,
};

use solana_pubkey::{Pubkey, pubkey};

/// Deployed TETHERLINE program id. Keep in sync with `programs/tetherline/src/lib.rs`.
pub const PROGRAM_ID: Pubkey = pubkey!("D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf");
