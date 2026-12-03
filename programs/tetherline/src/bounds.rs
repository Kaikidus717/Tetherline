//! Program-side re-export of the pure rule module.
//!
//! Keeping the actual functions in `tetherline-interface` lets the SDK simulate
//! with byte-identical logic and lets host tests run without SBF.

pub use tetherline_interface::bounds::*;
