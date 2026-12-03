use solana_pubkey::Pubkey;
use tetherline_interface::state::{MANDATE_DISC, MANDATE_VERSION, Mandate};

pub(crate) fn pk(byte: u8) -> Pubkey {
    Pubkey::new_from_array([byte; 32])
}

pub(crate) fn base_mandate() -> Mandate {
    Mandate {
        disc: MANDATE_DISC,
        version: MANDATE_VERSION,
        owner: pk(1),
        agent: pk(2),
        trader_account: pk(3),
        orderbook: pk(4),
        asset_id: 7,
        paused: 0,
        expires_at_slot: 1_000,
        max_base_lots_per_order: 10,
        max_buy_price_ticks: 101,
        min_sell_price_ticks: 100,
        min_slots_between_orders: 5,
        max_orders_total: 10,
        orders_used: 0,
        last_order_slot: 0,
        min_free_collateral_quote_lots: 10,
        min_collateral_quote_lots: 20,
        max_maintenance_margin_quote_lots: 100,
        max_collateral_drop_quote_lots: 5,
        max_net_exposure_base_lots: 50,
        reduce_only: 0,
        allow_flip: 0,
        bump: 255,
        guard_bump: 254,
    }
}
