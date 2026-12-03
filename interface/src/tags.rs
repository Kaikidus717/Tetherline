//! Instruction discriminants shared by the program, SDK, and tests.
//!
//! Anchor-style: the first 8 bytes of sha256("global:<instruction>").

use phoenix_rise_ix::sha2_const;

pub const OPEN_MANDATE: u64 = sha2_const(b"global:open_mandate");
pub const UPDATE_MANDATE: u64 = sha2_const(b"global:update_mandate");
pub const GUARDED_ORDER: u64 = sha2_const(b"global:guarded_order");
pub const CLOSE_MANDATE: u64 = sha2_const(b"global:close_mandate");

/// 8-byte discriminator for `open_mandate`.
pub const fn open_mandate_disc() -> [u8; 8] {
    OPEN_MANDATE.to_le_bytes()
}

/// 8-byte discriminator for `update_mandate`.
pub const fn update_mandate_disc() -> [u8; 8] {
    UPDATE_MANDATE.to_le_bytes()
}

/// 8-byte discriminator for `guarded_order`.
pub const fn guarded_order_disc() -> [u8; 8] {
    GUARDED_ORDER.to_le_bytes()
}

/// 8-byte discriminator for `close_mandate`.
pub const fn close_mandate_disc() -> [u8; 8] {
    CLOSE_MANDATE.to_le_bytes()
}
