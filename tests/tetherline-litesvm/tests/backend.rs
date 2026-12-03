//! TETHERLINE backend test matrix against the real Phoenix/Hawkeye binaries
//! in LiteSVM (via `phoenix-rise-litesvm-test`).

use litesvm::types::FailedTransactionMetadata;
use solana_instruction_error::InstructionError;
use solana_transaction_error::TransactionError;
use tetherline_interface::args::{SideArg, UpdateMandateArgs};
use tetherline_interface::error_codes;
use tetherline_litesvm::{Harness, default_open_args, default_order, default_order_at, setup};
use tetherline_sdk::{build_close_mandate_ix, build_update_mandate_ix};

fn custom_code(error: &TransactionError) -> Option<u32> {
    match error {
        TransactionError::InstructionError(_, InstructionError::Custom(code)) => Some(*code),
        _ => None,
    }
}

fn expect_ok(
    result: Result<litesvm::types::TransactionMetadata, FailedTransactionMetadata>,
    label: &str,
) -> litesvm::types::TransactionMetadata {
    result.unwrap_or_else(|error| {
        panic!(
            "{label} failed: {:?}\n{}",
            error.err,
            error.meta.logs.join("\n")
        )
    })
}

fn expect_code(
    result: Result<litesvm::types::TransactionMetadata, FailedTransactionMetadata>,
    code: u32,
    label: &str,
) -> FailedTransactionMetadata {
    match result {
        Ok(meta) => panic!(
            "{label} unexpectedly succeeded; logs:\n{}",
            meta.logs.join("\n")
        ),
        Err(error) => {
            assert_eq!(
                custom_code(&error.err),
                Some(code),
                "{label} returned {:?}; logs:\n{}",
                error.err,
                error.meta.logs.join("\n")
            );
            error
        }
    }
}

fn has_log(logs: &[String], needle: &str) -> bool {
    logs.iter().any(|line| line.contains(needle))
}

fn prepare(h: &mut Harness) {
    h.delegate_to_guard();
    let args = default_open_args(h);
    h.open_mandate(&args);
    h.prime_market();
    assert!(
        h.account_exists(&h.mandate_key()),
        "mandate account missing"
    );
}

#[test]
fn delegated_guard_order_fills_under_limits() {
    let Some(mut h) = setup() else {
        return;
    };
    prepare(&mut h);

    let pre = h.margin();
    let order = default_order(&h, SideArg::Bid, 5);
    let tx = expect_ok(h.guarded_order(&order), "guarded_order fill");

    println!("compute_units={}", tx.compute_units_consumed);
    for line in &tx.logs {
        if line.contains("TETHERLINE") || line.contains("Hawkeye margin") {
            println!("{line}");
        }
    }
    assert!(has_log(&tx.logs, "TETHERLINE_OK"), "missing TETHERLINE_OK");
    let mandate = h.mandate();
    assert_eq!(mandate.orders_used, 1);
    assert!(mandate.last_order_slot > 0);
    let post = h.margin();
    assert!(post.position_count >= 1, "fill should open a position");
    assert!(pre.collateral_quote_lots > post.collateral_quote_lots);
    // V3 finding (observed on the real venue): collateral_quote_lots reflects
    // fees/realized changes only; unrealized PnL lives in
    // discounted_unrealized_pnl_quote_lots / effective_collateral_quote_lots.
    assert_eq!(
        post.effective_collateral_quote_lots,
        post.collateral_quote_lots + post.discounted_unrealized_pnl_quote_lots
    );
    // V6: ~108k CU for PRE ViewMargin + delegated order + POST ViewMargin.
    assert!(
        tx.compute_units_consumed < 300_000,
        "unexpected CU: {}",
        tx.compute_units_consumed
    );
    println!(
        "V2 fill: cu={} pre_collateral={} post_collateral={} pre_maint={} post_maint={} unrealized={}",
        tx.compute_units_consumed,
        pre.collateral_quote_lots,
        post.collateral_quote_lots,
        pre.maintenance_margin_quote_lots,
        post.maintenance_margin_quote_lots,
        post.unrealized_pnl_quote_lots
    );
}

#[test]
fn wrong_agent_signer_is_rejected() {
    let Some(mut h) = setup() else {
        return;
    };
    prepare(&mut h);
    let before = h.mandate();
    let order = default_order(&h, SideArg::Bid, 5);
    let owner_seed = h.owner.seed.clone();
    let owner_key = h.owner_key();
    let error = expect_code(
        h.guarded_order_as(&owner_seed, owner_key, &order),
        error_codes::WRONG_AGENT,
        "wrong agent",
    );
    assert!(has_log(&error.meta.logs, "TETHERLINE_AGENT"));
    assert_eq!(h.mandate().orders_used, before.orders_used);
}

#[test]
fn non_owner_cannot_update_or_close() {
    let Some(mut h) = setup() else {
        return;
    };
    prepare(&mut h);
    let update = UpdateMandateArgs {
        paused: Some(1),
        ..Default::default()
    };
    let update_ix = build_update_mandate_ix(h.agent, h.mandate_key(), &update);
    let error = expect_code(
        h.context
            .try_send_instructions_with_metadata(vec![update_ix], &h.agent_seed),
        error_codes::UNAUTHORIZED,
        "non-owner update",
    );
    assert!(has_log(&error.meta.logs, "TETHERLINE_OWNER_ONLY"));

    let close_ix = build_close_mandate_ix(h.agent, h.mandate_key(), h.trader_key());
    let error = expect_code(
        h.context
            .try_send_instructions_with_metadata(vec![close_ix], &h.agent_seed),
        error_codes::UNAUTHORIZED,
        "non-owner close",
    );
    assert!(has_log(&error.meta.logs, "TETHERLINE_OWNER_ONLY"));
    assert!(h.account_exists(&h.mandate_key()));
}

#[test]
fn size_zero_and_corridor_rules_reject_before_cpi() {
    let Some(mut h) = setup() else {
        return;
    };
    prepare(&mut h);
    let before = h.trader_data();

    let over_cap = default_order(&h, SideArg::Bid, 26);
    expect_code(
        h.guarded_order(&over_cap),
        error_codes::SIZE_TOO_LARGE,
        "size over cap",
    );

    let above_buy_ceiling = default_order_at(&h, SideArg::Bid, 5, 101_000.0);
    expect_code(
        h.guarded_order(&above_buy_ceiling),
        error_codes::MAX_BUY_PRICE,
        "bid above ceiling",
    );

    let below_sell_floor = default_order_at(&h, SideArg::Ask, 5, 99_000.0);
    expect_code(
        h.guarded_order(&below_sell_floor),
        error_codes::MIN_SELL_PRICE,
        "ask below floor",
    );

    let mut zero_price = default_order(&h, SideArg::Bid, 5);
    zero_price.price_in_ticks = 0;
    expect_code(
        h.guarded_order(&zero_price),
        error_codes::PRICE_ZERO,
        "zero price",
    );

    assert_eq!(
        h.trader_data(),
        before,
        "pre-CPI refusals must not touch venue state"
    );
    assert_eq!(h.mandate().orders_used, 0);
}

#[test]
fn pause_expiry_cooldown_and_order_cap_are_enforced() {
    let Some(mut h) = setup() else {
        return;
    };
    prepare(&mut h);
    let order = default_order(&h, SideArg::Bid, 5);

    h.update_mandate(&UpdateMandateArgs {
        paused: Some(1),
        ..Default::default()
    });
    expect_code(h.guarded_order(&order), error_codes::PAUSED, "paused");
    h.update_mandate(&UpdateMandateArgs {
        paused: Some(0),
        ..Default::default()
    });

    h.update_mandate(&UpdateMandateArgs {
        expires_at_slot: Some(100),
        ..Default::default()
    });
    expect_code(h.guarded_order(&order), error_codes::EXPIRED, "expired");
    h.update_mandate(&UpdateMandateArgs {
        expires_at_slot: Some(100_000),
        min_slots_between_orders: Some(1_000),
        ..Default::default()
    });

    expect_ok(h.guarded_order(&order), "first fill before cooldown");
    assert_eq!(h.mandate().orders_used, 1);
    expect_code(
        h.guarded_order(&order),
        error_codes::COOLDOWN_ACTIVE,
        "cooldown",
    );

    h.update_mandate(&UpdateMandateArgs {
        min_slots_between_orders: Some(0),
        max_orders_total: Some(1),
        ..Default::default()
    });
    expect_code(
        h.guarded_order(&order),
        error_codes::ORDER_LIMIT_REACHED,
        "max orders",
    );
}

#[test]
fn v4_breaching_order_rolls_back_fill_and_counters() {
    let Some(mut h) = setup() else {
        return;
    };
    let mut open = default_open_args(&h);
    open.max_maintenance_margin_quote_lots = 1;
    h.delegate_to_guard();
    h.open_mandate(&open);
    h.prime_market();

    let before = h.trader_data();
    let error = expect_code(
        h.guarded_order(&default_order(&h, SideArg::Bid, 5)),
        error_codes::MAINTENANCE_CAP,
        "post-margin breach",
    );
    assert!(has_log(&error.meta.logs, "TETHERLINE_MAINTENANCE_CAP"));
    assert_eq!(
        h.trader_data(),
        before,
        "Phoenix fill must be rolled back atomically"
    );
    assert_eq!(h.mandate().orders_used, 0);
    assert_eq!(h.margin().position_count, 0, "position must be unchanged");
}

#[test]
fn risk_reducing_unwind_in_breach_is_accepted_and_increase_rejected() {
    let Some(mut h) = setup() else {
        return;
    };
    prepare(&mut h);
    expect_ok(
        h.guarded_order(&default_order(&h, SideArg::Bid, 5)),
        "open long",
    );

    let margin = h.margin();
    let floor = (margin.free_collateral_quote_lots as u64).saturating_add(1_000_000_000);
    h.update_mandate(&UpdateMandateArgs {
        min_free_collateral_quote_lots: Some(floor),
        ..Default::default()
    });

    let unwind = default_order(&h, SideArg::Ask, 5);
    let tx = expect_ok(h.guarded_order(&unwind), "risk-reducing unwind");
    assert!(
        has_log(&tx.logs, "state_exception=1"),
        "logs:\n{}",
        tx.logs.join("\n")
    );
    assert!(
        has_log(&tx.logs, "risk_reducing=1"),
        "logs:\n{}",
        tx.logs.join("\n")
    );
    assert_eq!(h.mandate().orders_used, 2);

    let before_increase = h.trader_data();
    let error = expect_code(
        h.guarded_order(&default_order(&h, SideArg::Bid, 5)),
        error_codes::FREE_COLLATERAL_FLOOR,
        "risk-increasing order while in breach",
    );
    assert!(has_log(&error.meta.logs, "TETHERLINE_FREE_COLLATERAL"));
    assert_eq!(h.trader_data(), before_increase);
}

#[test]
fn anti_flip_and_net_exposure_guardrails() {
    let Some(mut h) = setup() else {
        return;
    };
    let mut open = default_open_args(&h);
    open.allow_flip = 0;
    open.max_net_exposure_base_lots = 6;
    h.delegate_to_guard();
    h.open_mandate(&open);
    h.prime_market();

    let tx = expect_ok(
        h.guarded_order(&default_order(&h, SideArg::Bid, 5)),
        "open long with position guardrails",
    );
    println!("position-view CU={}", tx.compute_units_consumed);
    assert!(
        tx.compute_units_consumed < 500_000,
        "unexpected CU: {}",
        tx.compute_units_consumed
    );

    let before = h.trader_data();
    let increase = default_order(&h, SideArg::Bid, 2);
    expect_code(
        h.guarded_order(&increase),
        error_codes::NET_EXPOSURE_CAP,
        "net exposure cap",
    );
    assert_eq!(h.trader_data(), before);

    let flip = default_order(&h, SideArg::Ask, 10);
    expect_code(
        h.guarded_order(&flip),
        error_codes::FLIP_NOT_ALLOWED,
        "anti-flip",
    );
    assert_eq!(h.trader_data(), before);
}

#[test]
fn close_mandate_revokes_guard_and_closes_account() {
    let Some(mut h) = setup() else {
        return;
    };
    prepare(&mut h);
    let tx = h.close_mandate();
    println!("close CU={}", tx.compute_units_consumed);
    assert!(h.mandate_data().is_none(), "mandate account must be closed");
    assert!(h.account_exists(&h.guard_key()), "guard PDA persists");

    let data = h.trader_data();
    let header = phoenix_rise::accounts::trader::TraderHeader::try_from_account_bytes(&data)
        .expect("parse Phoenix trader header");
    assert_eq!(
        header.position_authority(),
        &h.owner_key().to_bytes(),
        "close must reset position_authority to the owner"
    );

    let order = default_order(&h, SideArg::Bid, 5);
    assert!(
        h.guarded_order(&order).is_err(),
        "agent must not trade after close"
    );
}

#[test]
fn wrong_market_and_program_accounts_are_rejected() {
    let Some(mut h) = setup() else {
        return;
    };
    prepare(&mut h);
    let order = default_order(&h, SideArg::Bid, 5);

    // Wrong market: ETH orderbook in a BTC mandate.
    let eth_orderbook = h.market_orderbook("ETH");
    let wrong_market_ix = tetherline_sdk::build_guarded_order_ix(
        h.agent,
        h.trader_key(),
        h.perp_asset_map,
        eth_orderbook,
        &h.global_trader_index,
        &h.active_trader_buffer,
        &order,
    )
    .expect("build wrong-market ix");
    expect_code(
        h.context.try_send_instructions_with_metadata(
            tetherline_litesvm::with_budget(1_400_000, vec![wrong_market_ix]),
            &h.agent_seed,
        ),
        error_codes::ORDERBOOK_MISMATCH,
        "wrong market",
    );

    // Wrong Phoenix program account.
    let mut ix = tetherline_sdk::build_guarded_order_ix(
        h.agent,
        h.trader_key(),
        h.perp_asset_map,
        h.orderbook,
        &h.global_trader_index,
        &h.active_trader_buffer,
        &order,
    )
    .expect("build ix");
    ix.accounts[4].pubkey = phoenix_rise_ix::constants::SYSTEM_PROGRAM_ID;
    expect_code(
        h.context.try_send_instructions_with_metadata(
            tetherline_litesvm::with_budget(1_400_000, vec![ix]),
            &h.agent_seed,
        ),
        error_codes::WRONG_PROGRAM,
        "wrong Phoenix program",
    );

    // Wrong Hawkeye program account.
    let mut ix = tetherline_sdk::build_guarded_order_ix(
        h.agent,
        h.trader_key(),
        h.perp_asset_map,
        h.orderbook,
        &h.global_trader_index,
        &h.active_trader_buffer,
        &order,
    )
    .expect("build ix");
    ix.accounts[10].pubkey = phoenix_rise_ix::constants::SYSTEM_PROGRAM_ID;
    expect_code(
        h.context.try_send_instructions_with_metadata(
            tetherline_litesvm::with_budget(1_400_000, vec![ix]),
            &h.agent_seed,
        ),
        error_codes::WRONG_PROGRAM,
        "wrong Hawkeye program",
    );
}

#[test]
fn direct_phoenix_bypass_is_rejected() {
    use phoenix_rise_ix::market_order::{
        MarketOrderDelegatedParams, MarketOrderParams, create_place_market_order_delegated_ix,
    };
    use phoenix_rise_ix::types::{OrderFlags, SelfTradeBehavior, Side};

    let Some(mut h) = setup() else {
        return;
    };
    prepare(&mut h);

    let market_order = MarketOrderParams::builder()
        .trader(h.agent)
        .trader_account(h.trader_key())
        .perp_asset_map(h.perp_asset_map)
        .orderbook(h.orderbook)
        .spline_collection(tetherline_interface::pda::spline_collection_address(&h.orderbook).0)
        .global_trader_index(h.global_trader_index.clone())
        .active_trader_buffer(h.active_trader_buffer.clone())
        .side(Side::Bid)
        .price_in_ticks(h.price_ticks(100_500.0))
        .num_base_lots(1)
        .min_base_lots_to_fill(1)
        .min_quote_lots_to_fill(0)
        .self_trade_behavior(SelfTradeBehavior::Abort)
        .match_limit(10)
        .client_order_id(0)
        .last_valid_slot(0)
        .order_flags(OrderFlags::None)
        .cancel_existing(false)
        .build()
        .expect("market order params");
    let delegated = MarketOrderDelegatedParams::builder()
        .market_order(market_order)
        .trader_wallet(h.agent)
        .permission_account(h.agent)
        .build()
        .expect("delegated params");
    let ix: solana_instruction::Instruction = create_place_market_order_delegated_ix(delegated)
        .expect("delegated ix")
        .into();

    let result = h.context.try_send_instructions_with_metadata(
        tetherline_litesvm::with_budget(400_000, vec![ix]),
        &h.agent_seed,
    );
    match result {
        Ok(meta) => panic!(
            "direct Phoenix bypass unexpectedly succeeded; logs:\n{}",
            meta.logs.join("\n")
        ),
        Err(error) => {
            println!(
                "bypass rejected at venue: {:?}\n{}",
                error.err,
                error.meta.logs.join("\n")
            );
        }
    }
}

#[test]
fn collateral_drop_limit_blocks_fee_heavy_fill_and_rolls_back() {
    let Some(mut h) = setup() else {
        return;
    };
    let mut open = default_open_args(&h);
    open.max_collateral_drop_quote_lots = 1;
    h.delegate_to_guard();
    h.open_mandate(&open);
    h.prime_market();

    let before = h.trader_data();
    let error = expect_code(
        h.guarded_order(&default_order(&h, SideArg::Bid, 5)),
        error_codes::COLLATERAL_DROP,
        "collateral drop cap",
    );
    assert!(has_log(&error.meta.logs, "TETHERLINE_COLLATERAL_DROP"));
    assert_eq!(h.trader_data(), before);
    assert_eq!(h.mandate().orders_used, 0);
}

#[test]
fn owner_can_rotate_agent() {
    let Some(mut h) = setup() else {
        return;
    };
    prepare(&mut h);
    let order = default_order(&h, SideArg::Bid, 5);

    expect_code(
        h.guarded_order_as(&h.owner.seed.clone(), h.owner_key(), &order),
        error_codes::WRONG_AGENT,
        "old agent before rotation",
    );

    h.update_mandate(&UpdateMandateArgs {
        agent: Some(h.owner_key()),
        ..Default::default()
    });

    expect_code(
        h.guarded_order(&order),
        error_codes::WRONG_AGENT,
        "old agent after rotation",
    );

    let owner_seed = h.owner.seed.clone();
    let owner_key = h.owner_key();
    let tx = expect_ok(
        h.guarded_order_as(&owner_seed, owner_key, &order),
        "new agent fill",
    );
    assert!(has_log(&tx.logs, "TETHERLINE_OK"));
    assert_eq!(h.mandate().orders_used, 1);
}

#[test]
fn reduce_only_mode_blocks_increases_and_allows_reductions() {
    let Some(mut h) = setup() else {
        return;
    };
    prepare(&mut h);
    expect_ok(
        h.guarded_order(&default_order(&h, SideArg::Bid, 5)),
        "open long",
    );
    h.update_mandate(&UpdateMandateArgs {
        reduce_only: Some(1),
        ..Default::default()
    });

    let before = h.trader_data();
    let increase = default_order(&h, SideArg::Bid, 2);
    assert!(
        h.guarded_order(&increase).is_err(),
        "reduce-only increase must fail"
    );
    assert_eq!(h.trader_data(), before);

    let reduce = default_order(&h, SideArg::Ask, 2);
    let tx = expect_ok(h.guarded_order(&reduce), "reduce-only reduction");
    assert!(has_log(&tx.logs, "TETHERLINE_OK"));
    assert_eq!(h.mandate().orders_used, 2);
}
