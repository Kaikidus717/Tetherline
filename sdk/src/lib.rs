//! Host-side builders and decoders for the TETHERLINE program.

pub mod decode;
pub mod ix;
pub mod pda;

pub use decode::{DecodedRevert, RuleLog, decode_error, decode_logs, decode_revert};
pub use ix::{
    BuildError, build_close_mandate_ix, build_guarded_order_ix, build_open_mandate_ix,
    build_update_mandate_ix,
};
pub use pda::{
    active_trader_buffer_header_address, global_trader_index_header_address, guard_address,
    mandate_address, phoenix_trader_address, spline_collection_address,
};
