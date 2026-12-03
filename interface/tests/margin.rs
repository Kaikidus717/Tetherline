mod common;

use common::base_mandate;
use tetherline_interface::bounds::{MarginSnapshot, Rule, check_position, evaluate_margin};
use tetherline_interface::state::DISABLED_MAX;

fn pre() -> MarginSnapshot {
    MarginSnapshot {
        collateral_quote_lots: 100,
        free_collateral_quote_lots: 50,
        maintenance_margin_quote_lots: 20,
        is_liquidatable: false,
    }
}

#[test]
fn anti_flip_blocks_crossing_zero() {
    let m = base_mandate();
    assert_eq!(check_position(&m, 10, -1).unwrap_err().rule, Rule::Flip);
    let mut allowed = m;
    allowed.allow_flip = 1;
    assert!(check_position(&allowed, 10, -1).is_ok());
}

#[test]
fn reduce_only_never_increases_or_flips() {
    let mut m = base_mandate();
    m.reduce_only = 1;
    assert!(check_position(&m, 10, 4).is_ok());
    assert_eq!(
        check_position(&m, 10, 11).unwrap_err().rule,
        Rule::ReduceOnly
    );
    assert_eq!(
        check_position(&m, 10, -1).unwrap_err().rule,
        Rule::ReduceOnly
    );
    assert!(check_position(&m, -10, -4).is_ok());
    assert!(check_position(&m, -10, -10).is_ok());
    assert_eq!(check_position(&m, 0, 1).unwrap_err().rule, Rule::ReduceOnly);
}

#[test]
fn net_exposure_caps_increases_but_allows_reduction() {
    let m = base_mandate();
    assert_eq!(
        check_position(&m, 40, 51).unwrap_err().rule,
        Rule::NetExposure
    );
    assert!(check_position(&m, 60, 55).is_ok());
    let mut disabled = m;
    disabled.max_net_exposure_base_lots = DISABLED_MAX;
    assert!(check_position(&disabled, 0, 5_000).is_ok());
}

#[test]
fn post_liquidatable_is_rejected() {
    let m = base_mandate();
    let mut post = pre();
    post.is_liquidatable = true;
    assert_eq!(
        evaluate_margin(&pre(), &post, &m).unwrap_err().rule,
        Rule::Liquidatable
    );
}

#[test]
fn risk_reducing_can_unwind_when_already_liquidatable() {
    let m = base_mandate();
    let pre_snapshot = MarginSnapshot {
        collateral_quote_lots: 100,
        free_collateral_quote_lots: 0,
        maintenance_margin_quote_lots: 90,
        is_liquidatable: true,
    };
    let post_snapshot = MarginSnapshot {
        collateral_quote_lots: 99,
        free_collateral_quote_lots: 1,
        maintenance_margin_quote_lots: 80,
        is_liquidatable: true,
    };
    let outcome = evaluate_margin(&pre_snapshot, &post_snapshot, &m).unwrap();
    assert!(outcome.risk_reducing);
}

#[test]
fn collateral_drop_limit_is_enforced() {
    let m = base_mandate();
    let mut post = pre();
    post.collateral_quote_lots = 94;
    let err = evaluate_margin(&pre(), &post, &m).unwrap_err();
    assert_eq!(err.rule, Rule::CollateralDrop);
    assert_eq!(err.actual, 6);
    assert_eq!(err.limit, 5);
}

#[test]
fn floors_and_maintenance_cap_are_enforced() {
    let mut m = base_mandate();
    m.max_collateral_drop_quote_lots = DISABLED_MAX;
    let mut low_free = pre();
    low_free.free_collateral_quote_lots = 9;
    low_free.maintenance_margin_quote_lots = 30;
    assert_eq!(
        evaluate_margin(&pre(), &low_free, &m).unwrap_err().rule,
        Rule::FreeCollateral
    );

    let mut low_collateral = pre();
    low_collateral.collateral_quote_lots = 19;
    low_collateral.maintenance_margin_quote_lots = 30;
    assert_eq!(
        evaluate_margin(&pre(), &low_collateral, &m)
            .unwrap_err()
            .rule,
        Rule::CollateralFloor
    );

    let mut high_maint = pre();
    high_maint.maintenance_margin_quote_lots = 101;
    assert_eq!(
        evaluate_margin(&pre(), &high_maint, &m).unwrap_err().rule,
        Rule::MaintenanceCap
    );
}

#[test]
fn state_breach_is_allowed_only_when_risk_reducing() {
    let m = base_mandate();
    let pre_snapshot = MarginSnapshot {
        collateral_quote_lots: 100,
        free_collateral_quote_lots: 9,
        maintenance_margin_quote_lots: 50,
        is_liquidatable: false,
    };
    let post_risk_reducing = MarginSnapshot {
        collateral_quote_lots: 100,
        free_collateral_quote_lots: 9,
        maintenance_margin_quote_lots: 40,
        is_liquidatable: false,
    };
    let outcome = evaluate_margin(&pre_snapshot, &post_risk_reducing, &m).unwrap();
    assert!(outcome.state_exception);

    let post_worse = MarginSnapshot {
        collateral_quote_lots: 100,
        free_collateral_quote_lots: 8,
        maintenance_margin_quote_lots: 60,
        is_liquidatable: false,
    };
    assert_eq!(
        evaluate_margin(&pre_snapshot, &post_worse, &m)
            .unwrap_err()
            .rule,
        Rule::FreeCollateral
    );
}

#[test]
fn disabled_drop_limit_accepts_large_drop() {
    let mut m = base_mandate();
    m.max_collateral_drop_quote_lots = DISABLED_MAX;
    let mut post = pre();
    post.collateral_quote_lots = 90;
    assert!(evaluate_margin(&pre(), &post, &m).is_ok());
}
