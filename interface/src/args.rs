//! Instruction argument layouts (Borsh), shared by the program, SDK and tests.

use borsh::{BorshDeserialize, BorshSerialize};
use solana_pubkey::Pubkey;

/// Order side. Discriminants match Phoenix's `Side` (`Bid = 0`, `Ask = 1`).
#[repr(u8)]
#[derive(BorshSerialize, BorshDeserialize, Clone, Copy, Debug, Default, PartialEq, Eq)]
#[borsh(use_discriminant = true)]
pub enum SideArg {
    #[default]
    Bid = 0,
    Ask = 1,
}

/// `open_mandate` arguments.
#[derive(BorshSerialize, BorshDeserialize, Clone, Debug, Default, PartialEq, Eq)]
pub struct OpenMandateArgs {
    /// Phoenix portfolio index (first byte of the trader PDA schema).
    pub portfolio_index: u8,
    /// Phoenix subaccount index (second byte of the trader PDA schema).
    pub subaccount_index: u8,
    /// Untrusted signer for `guarded_order`.
    pub agent: Pubkey,
    /// Phoenix orderbook for the single guarded market.
    pub orderbook: Pubkey,
    /// Inclusive last slot for guarded orders.
    pub expires_at_slot: u64,
    pub max_base_lots_per_order: u64,
    pub max_buy_price_ticks: u64,
    pub min_sell_price_ticks: u64,
    pub min_slots_between_orders: u64,
    pub max_orders_total: u64,
    pub min_free_collateral_quote_lots: u64,
    pub min_collateral_quote_lots: u64,
    pub max_maintenance_margin_quote_lots: u64,
    pub max_collateral_drop_quote_lots: u64,
    pub max_net_exposure_base_lots: u64,
    pub reduce_only: u8,
    pub allow_flip: u8,
}

/// `update_mandate` arguments. `None` leaves the field unchanged.
#[derive(BorshSerialize, BorshDeserialize, Clone, Debug, Default, PartialEq, Eq)]
pub struct UpdateMandateArgs {
    pub agent: Option<Pubkey>,
    pub paused: Option<u8>,
    pub expires_at_slot: Option<u64>,
    pub max_base_lots_per_order: Option<u64>,
    pub max_buy_price_ticks: Option<u64>,
    pub min_sell_price_ticks: Option<u64>,
    pub min_slots_between_orders: Option<u64>,
    pub max_orders_total: Option<u64>,
    pub min_free_collateral_quote_lots: Option<u64>,
    pub min_collateral_quote_lots: Option<u64>,
    pub max_maintenance_margin_quote_lots: Option<u64>,
    pub max_collateral_drop_quote_lots: Option<u64>,
    pub max_net_exposure_base_lots: Option<u64>,
    pub reduce_only: Option<u8>,
    pub allow_flip: Option<u8>,
}

/// `guarded_order` arguments. Everything else is built by the program.
#[derive(BorshSerialize, BorshDeserialize, Clone, Debug, Default, PartialEq, Eq)]
pub struct GuardedOrderArgs {
    pub side: SideArg,
    pub num_base_lots: u64,
    pub price_in_ticks: u64,
    pub last_valid_slot: u64,
    pub match_limit: u64,
    pub min_base_lots_to_fill: u64,
    /// Number of remaining accounts that are global-trader-index arenas.
    pub global_trader_index_count: u8,
    /// Number of remaining accounts that are active-trader-buffer arenas.
    pub active_trader_buffer_count: u8,
}
