mod common;

use common::base_mandate;
use tetherline_interface::args::SideArg;
use tetherline_interface::bounds::{OrderLimits, Rule, check_order_limits, validate_config};
use tetherline_interface::state::{DISABLED_MAX, Mandate};

fn order() -> OrderLimits {
    OrderLimits {
        side: SideArg::Bid,
        num_base_lots: 5,
        price_in_ticks: 100,
        last_valid_slot: 0,
        min_base_lots_to_fill: 5,
    }
}

#[test]
fn valid_config_passes() {
    assert!(validate_config(&base_mandate(), 200, true).is_ok());
}

#[test]
fn inverted_corridor_is_rejected() {
    let mut m = base_mandate();
    m.min_sell_price_ticks = 200;
    let err = validate_config(&m, 200, true).unwrap_err();
    assert_eq!(err.rule, Rule::Corridor);
    assert_eq!(err.actual, 200);
    assert_eq!(err.limit, 101);
}

#[test]
fn required_limits_cannot_be_zero() {
    let mutations: [fn(&mut Mandate); 6] = [
        |m| m.max_base_lots_per_order = 0,
        |m| m.max_buy_price_ticks = 0,
        |m| m.min_sell_price_ticks = 0,
        |m| m.min_collateral_quote_lots = 0,
        |m| m.max_orders_total = 0,
        |m| m.expires_at_slot = 0,
    ];
    for mutate in mutations {
        let mut m = base_mandate();
        mutate(&mut m);
        assert!(validate_config(&m, 0, true).is_err());
    }
}

#[test]
fn open_requires_future_expiry_but_update_allows_past() {
    let mut m = base_mandate();
    m.expires_at_slot = 100;
    assert_eq!(
        validate_config(&m, 100, true).unwrap_err().rule,
        Rule::Expired
    );
    assert!(validate_config(&m, 100, false).is_ok());
}

#[test]
fn disabled_max_is_allowed() {
    let mut m = base_mandate();
    m.max_net_exposure_base_lots = DISABLED_MAX;
    m.max_maintenance_margin_quote_lots = DISABLED_MAX;
    m.max_collateral_drop_quote_lots = DISABLED_MAX;
    assert!(validate_config(&m, 0, true).is_ok());
}

#[test]
fn order_size_must_be_within_cap() {
    let m = base_mandate();
    let mut o = order();
    o.num_base_lots = 11;
    assert_eq!(check_order_limits(&m, &o, 10).unwrap_err().rule, Rule::Size);
    o.num_base_lots = 0;
    assert_eq!(check_order_limits(&m, &o, 10).unwrap_err().rule, Rule::Size);
}

#[test]
fn price_corridor_is_side_aware() {
    let m = base_mandate();
    let mut o = order();
    o.side = SideArg::Bid;
    o.price_in_ticks = 102;
    assert_eq!(
        check_order_limits(&m, &o, 10).unwrap_err().rule,
        Rule::MaxBuyPrice
    );
    o.side = SideArg::Ask;
    o.price_in_ticks = 99;
    assert_eq!(
        check_order_limits(&m, &o, 10).unwrap_err().rule,
        Rule::MinSellPrice
    );
    o.price_in_ticks = 0;
    assert_eq!(
        check_order_limits(&m, &o, 10).unwrap_err().rule,
        Rule::PriceZero
    );
}

#[test]
fn cooldown_blocks_early_second_order() {
    let mut m = base_mandate();
    m.last_order_slot = 100;
    assert_eq!(
        check_order_limits(&m, &order(), 104).unwrap_err().rule,
        Rule::Cooldown
    );
    assert!(check_order_limits(&m, &order(), 105).is_ok());
}

#[test]
fn max_orders_and_expiry_are_enforced() {
    let mut m = base_mandate();
    m.orders_used = 10;
    assert_eq!(
        check_order_limits(&m, &order(), 10).unwrap_err().rule,
        Rule::MaxOrders
    );
    m.orders_used = 0;
    m.expires_at_slot = 9;
    assert_eq!(
        check_order_limits(&m, &order(), 10).unwrap_err().rule,
        Rule::Expired
    );
}

#[test]
fn min_fill_and_last_valid_slot_are_checked() {
    let m = base_mandate();
    let mut o = order();
    o.min_base_lots_to_fill = 6;
    assert_eq!(
        check_order_limits(&m, &o, 10).unwrap_err().rule,
        Rule::MinFill
    );
    o.min_base_lots_to_fill = 5;
    o.last_valid_slot = 1_001;
    assert_eq!(
        check_order_limits(&m, &o, 10).unwrap_err().rule,
        Rule::LastValidSlot
    );
    o.last_valid_slot = 5;
    assert_eq!(
        check_order_limits(&m, &o, 10).unwrap_err().rule,
        Rule::LastValidSlot
    );
}
