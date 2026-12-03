//! The TETHERLINE mandate account.
//!
//! The layout is Borsh-serialized exactly in field order. `disc` is the first
//! `u64` of the account data and equals [`MANDATE_DISC`], mirroring the
//! account-discriminant convention used by Phoenix (`sha2_const("account:...")`).

use borsh::{BorshDeserialize, BorshSerialize};
use phoenix_rise_ix::sha2_const;
use solana_pubkey::Pubkey;

use crate::args::SideArg;

/// Account discriminant: first 8 bytes of sha256("account:tetherline_mandate").
pub const MANDATE_DISC: u64 = sha2_const(b"account:tetherline_mandate");
/// Current mandate layout version.
pub const MANDATE_VERSION: u8 = 1;
/// PDA seed for `["mandate", trader_account]`.
pub const MANDATE_SEED: &[u8] = b"mandate";
/// PDA seed for `["guard", trader_account]`.
pub const GUARD_SEED: &[u8] = b"guard";
/// Maximums use `u64::MAX` to mean "disabled".
pub const DISABLED_MAX: u64 = u64::MAX;

/// Serialized size of [`Mandate`]. Borsh has no padding.
pub const MANDATE_SPACE: usize = 250;

/// Owner-configured leash for one Phoenix trader account and one market.
#[derive(BorshSerialize, BorshDeserialize, Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Mandate {
    /// Account discriminant, see [`MANDATE_DISC`].
    pub disc: u64,
    /// Layout version, see [`MANDATE_VERSION`].
    pub version: u8,
    /// Wallet authority that owns the Phoenix trader account.
    pub owner: Pubkey,
    /// Untrusted signer allowed to call `guarded_order`.
    pub agent: Pubkey,
    /// Phoenix trader PDA (derived from owner + portfolio/subaccount indexes).
    pub trader_account: Pubkey,
    /// Phoenix orderbook account for the single market this mandate covers.
    pub orderbook: Pubkey,
    /// Asset id read from the orderbook header at open time (v3 net-exposure).
    pub asset_id: u32,
    /// 0 = active, 1 = paused by owner.
    pub paused: u8,
    /// Last slot at which a guarded order may execute (inclusive).
    pub expires_at_slot: u64,

    // ---- order limits, checked before any CPI ----
    pub max_base_lots_per_order: u64,
    /// Highest limit price the agent may use on a bid.
    pub max_buy_price_ticks: u64,
    /// Lowest limit price the agent may use on an ask.
    pub min_sell_price_ticks: u64,
    /// 0 disables the cooldown.
    pub min_slots_between_orders: u64,
    /// Maximum lifetime orders; `u64::MAX` disables the cap.
    pub max_orders_total: u64,
    pub orders_used: u64,
    pub last_order_slot: u64,

    // ---- state limits, checked against Hawkeye ViewMargin ----
    /// 0 disables the free-collateral floor.
    pub min_free_collateral_quote_lots: u64,
    /// Required collateral floor; must be > 0 at open/update.
    pub min_collateral_quote_lots: u64,
    /// 0 forbids any maintenance margin; `u64::MAX` disables the cap.
    pub max_maintenance_margin_quote_lots: u64,
    /// Maximum `PRE.collateral - POST.collateral`, saturating at 0.
    pub max_collateral_drop_quote_lots: u64,

    // ---- v3 position guardrails ----
    /// Maximum absolute net position in base lots; `u64::MAX` disables the cap.
    pub max_net_exposure_base_lots: u64,
    /// 1 = submit every order with Phoenix `ReduceOnly`.
    pub reduce_only: u8,
    /// 0 = reject single orders that flip net long <-> net short.
    pub allow_flip: u8,

    // ---- PDA bumps ----
    pub bump: u8,
    pub guard_bump: u8,
}

impl Mandate {
    /// True when no position guardrail requires the extra per-asset Hawkeye view.
    pub fn skips_position_view(&self) -> bool {
        self.max_net_exposure_base_lots == DISABLED_MAX
            && self.reduce_only == 0
            && self.allow_flip != 0
    }

    /// Map the wire side argument into the stored-side convention used by rules.
    pub fn side_is_bid(side: SideArg) -> bool {
        matches!(side, SideArg::Bid)
    }

    /// True when the owner has paused the mandate.
    pub fn is_paused(&self) -> bool {
        self.paused != 0
    }
}
