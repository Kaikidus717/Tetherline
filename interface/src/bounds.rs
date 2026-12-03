//! Pure, integer-only mandate rule evaluation.
//!
//! Shared verbatim by the on-chain program (pre-CPI checks and POST
//! evaluation) and by host-side tests/SDK simulation. No floating point and no
//! clock access: callers pass the current slot in.

use crate::args::SideArg;
use crate::error_codes;
use crate::state::{DISABLED_MAX, MANDATE_VERSION, Mandate};

/// One named guardrail.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Rule {
    Config,
    Corridor,
    PriceZero,
    Size,
    MaxBuyPrice,
    MinSellPrice,
    Cooldown,
    MaxOrders,
    Expired,
    LastValidSlot,
    MinFill,
    NetExposure,
    ReduceOnly,
    Flip,
    Liquidatable,
    CollateralDrop,
    FreeCollateral,
    CollateralFloor,
    MaintenanceCap,
}

impl Rule {
    /// Rule label used in `TETHERLINE_<RULE> actual=... limit=...` logs.
    pub const fn label(self) -> &'static str {
        match self {
            Self::Config => "CONFIG",
            Self::Corridor => "CORRIDOR",
            Self::PriceZero => "PRICE",
            Self::Size => "SIZE",
            Self::MaxBuyPrice => "MAX_BUY_PRICE",
            Self::MinSellPrice => "MIN_SELL_PRICE",
            Self::Cooldown => "COOLDOWN",
            Self::MaxOrders => "MAX_ORDERS",
            Self::Expired => "EXPIRED",
            Self::LastValidSlot => "LAST_VALID_SLOT",
            Self::MinFill => "MIN_FILL",
            Self::NetExposure => "NET_EXPOSURE",
            Self::ReduceOnly => "REDUCE_ONLY",
            Self::Flip => "FLIP",
            Self::Liquidatable => "LIQUIDATABLE",
            Self::CollateralDrop => "COLLATERAL_DROP",
            Self::FreeCollateral => "FREE_COLLATERAL",
            Self::CollateralFloor => "COLLATERAL_FLOOR",
            Self::MaintenanceCap => "MAINTENANCE_CAP",
        }
    }

    /// Stable custom error code for this rule.
    pub const fn error_code(self) -> u32 {
        match self {
            Self::Config | Self::Corridor => error_codes::INVALID_CONFIG,
            Self::PriceZero => error_codes::PRICE_ZERO,
            Self::Size => error_codes::SIZE_TOO_LARGE,
            Self::MaxBuyPrice => error_codes::MAX_BUY_PRICE,
            Self::MinSellPrice => error_codes::MIN_SELL_PRICE,
            Self::Cooldown => error_codes::COOLDOWN_ACTIVE,
            Self::MaxOrders => error_codes::ORDER_LIMIT_REACHED,
            Self::Expired => error_codes::EXPIRED,
            Self::LastValidSlot => error_codes::SLOT_INVALID,
            Self::MinFill => error_codes::MIN_FILL_INVALID,
            Self::NetExposure => error_codes::NET_EXPOSURE_CAP,
            Self::ReduceOnly => error_codes::REDUCE_ONLY_VIOLATION,
            Self::Flip => error_codes::FLIP_NOT_ALLOWED,
            Self::Liquidatable => error_codes::LIQUIDATABLE,
            Self::CollateralDrop => error_codes::COLLATERAL_DROP,
            Self::FreeCollateral => error_codes::FREE_COLLATERAL_FLOOR,
            Self::CollateralFloor => error_codes::COLLATERAL_FLOOR,
            Self::MaintenanceCap => error_codes::MAINTENANCE_CAP,
        }
    }
}

/// A failed rule with the exact numbers to log.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Breach {
    pub rule: Rule,
    pub actual: i128,
    pub limit: i128,
}

impl Breach {
    pub const fn new(rule: Rule, actual: i128, limit: i128) -> Self {
        Self {
            rule,
            actual,
            limit,
        }
    }

    pub const fn flag(rule: Rule) -> Self {
        Self {
            rule,
            actual: 0,
            limit: 0,
        }
    }
}

/// The agent-supplied order fields that participate in pre-CPI checks.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct OrderLimits {
    pub side: SideArg,
    pub num_base_lots: u64,
    pub price_in_ticks: u64,
    pub last_valid_slot: u64,
    pub min_base_lots_to_fill: u64,
}

/// Hawkeye margin fields used by the rules.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct MarginSnapshot {
    pub collateral_quote_lots: i64,
    pub free_collateral_quote_lots: i64,
    pub maintenance_margin_quote_lots: u64,
    pub is_liquidatable: bool,
}

/// Result of a passing POST evaluation.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct MarginOutcome {
    pub risk_reducing: bool,
    /// True when a state limit failed but the risk-reducing exception applied.
    pub state_exception: bool,
    /// `max(0, PRE.collateral - POST.collateral)`.
    pub collateral_drop: i128,
}

/// Validate a mandate configuration at open or after an update.
pub fn validate_config(
    m: &Mandate,
    current_slot: u64,
    require_future_expiry: bool,
) -> Result<(), Breach> {
    if m.version != MANDATE_VERSION {
        return Err(Breach::flag(Rule::Config));
    }
    if m.agent == [0u8; 32].into() || m.orderbook == [0u8; 32].into() {
        return Err(Breach::flag(Rule::Config));
    }
    if m.reduce_only > 1 || m.allow_flip > 1 {
        return Err(Breach::flag(Rule::Config));
    }
    if m.max_base_lots_per_order == 0
        || m.max_buy_price_ticks == 0
        || m.min_sell_price_ticks == 0
        || m.min_collateral_quote_lots == 0
        || m.max_orders_total == 0
        || m.expires_at_slot == 0
    {
        return Err(Breach::flag(Rule::Config));
    }
    if m.min_sell_price_ticks > m.max_buy_price_ticks {
        return Err(Breach::new(
            Rule::Corridor,
            m.min_sell_price_ticks as i128,
            m.max_buy_price_ticks as i128,
        ));
    }
    if require_future_expiry && m.expires_at_slot <= current_slot {
        return Err(Breach::new(
            Rule::Expired,
            current_slot as i128,
            m.expires_at_slot as i128,
        ));
    }
    Ok(())
}

/// Check all pre-CPI order and session limits.
pub fn check_order_limits(
    m: &Mandate,
    order: &OrderLimits,
    current_slot: u64,
) -> Result<(), Breach> {
    if current_slot > m.expires_at_slot {
        return Err(Breach::new(
            Rule::Expired,
            current_slot as i128,
            m.expires_at_slot as i128,
        ));
    }

    if order.num_base_lots == 0 || order.num_base_lots > m.max_base_lots_per_order {
        return Err(Breach::new(
            Rule::Size,
            order.num_base_lots as i128,
            m.max_base_lots_per_order as i128,
        ));
    }

    if order.price_in_ticks == 0 {
        return Err(Breach::new(Rule::PriceZero, 0, 1));
    }
    match order.side {
        SideArg::Bid => {
            if order.price_in_ticks > m.max_buy_price_ticks {
                return Err(Breach::new(
                    Rule::MaxBuyPrice,
                    order.price_in_ticks as i128,
                    m.max_buy_price_ticks as i128,
                ));
            }
        }
        SideArg::Ask => {
            if order.price_in_ticks < m.min_sell_price_ticks {
                return Err(Breach::new(
                    Rule::MinSellPrice,
                    order.price_in_ticks as i128,
                    m.min_sell_price_ticks as i128,
                ));
            }
        }
    }

    if m.min_slots_between_orders > 0 && m.last_order_slot > 0 {
        let next_allowed = m
            .last_order_slot
            .checked_add(m.min_slots_between_orders)
            .unwrap_or(u64::MAX);
        if current_slot < next_allowed {
            return Err(Breach::new(
                Rule::Cooldown,
                current_slot as i128,
                next_allowed as i128,
            ));
        }
    }

    if m.max_orders_total != DISABLED_MAX && m.orders_used >= m.max_orders_total {
        return Err(Breach::new(
            Rule::MaxOrders,
            m.orders_used.saturating_add(1) as i128,
            m.max_orders_total as i128,
        ));
    }

    if order.min_base_lots_to_fill > order.num_base_lots {
        return Err(Breach::new(
            Rule::MinFill,
            order.min_base_lots_to_fill as i128,
            order.num_base_lots as i128,
        ));
    }

    if order.last_valid_slot != 0
        && (order.last_valid_slot < current_slot || order.last_valid_slot > m.expires_at_slot)
    {
        return Err(Breach::new(
            Rule::LastValidSlot,
            order.last_valid_slot as i128,
            m.expires_at_slot as i128,
        ));
    }

    Ok(())
}

/// Enforce reduce-only, anti-flip and max-net-exposure on the post-fill position.
pub fn check_position(m: &Mandate, pre_base_lots: i64, post_base_lots: i64) -> Result<(), Breach> {
    if m.reduce_only != 0 {
        let allowed = if pre_base_lots > 0 {
            post_base_lots >= 0 && post_base_lots <= pre_base_lots
        } else if pre_base_lots < 0 {
            post_base_lots <= 0 && post_base_lots >= pre_base_lots
        } else {
            post_base_lots == 0
        };
        if !allowed {
            return Err(Breach::new(
                Rule::ReduceOnly,
                post_base_lots as i128,
                pre_base_lots as i128,
            ));
        }
    }

    if m.allow_flip == 0
        && ((pre_base_lots > 0 && post_base_lots < 0) || (pre_base_lots < 0 && post_base_lots > 0))
    {
        return Err(Breach::new(
            Rule::Flip,
            post_base_lots as i128,
            pre_base_lots as i128,
        ));
    }

    if m.max_net_exposure_base_lots != DISABLED_MAX {
        let post_abs = post_base_lots.unsigned_abs();
        let pre_abs = pre_base_lots.unsigned_abs();
        if post_abs > m.max_net_exposure_base_lots && post_abs >= pre_abs {
            return Err(Breach::new(
                Rule::NetExposure,
                post_abs as i128,
                m.max_net_exposure_base_lots as i128,
            ));
        }
    }

    Ok(())
}

/// Evaluate the always-on POST rules and the risk-reducing unwind exception.
pub fn evaluate_margin(
    pre: &MarginSnapshot,
    post: &MarginSnapshot,
    m: &Mandate,
) -> Result<MarginOutcome, Breach> {
    let risk_reducing = post.maintenance_margin_quote_lots < pre.maintenance_margin_quote_lots
        && post.free_collateral_quote_lots >= pre.free_collateral_quote_lots;

    // Always: no liquidatable POST, except a risk-reducing order when PRE was
    // already liquidatable.
    if post.is_liquidatable && !(pre.is_liquidatable && risk_reducing) {
        return Err(Breach::new(Rule::Liquidatable, 1, 0));
    }

    // Always: per-order collateral drop cap, saturating at zero.
    let collateral_drop = if post.collateral_quote_lots < pre.collateral_quote_lots {
        pre.collateral_quote_lots as i128 - post.collateral_quote_lots as i128
    } else {
        0
    };
    if m.max_collateral_drop_quote_lots != DISABLED_MAX
        && collateral_drop > m.max_collateral_drop_quote_lots as i128
    {
        return Err(Breach::new(
            Rule::CollateralDrop,
            collateral_drop,
            m.max_collateral_drop_quote_lots as i128,
        ));
    }

    // State limits.
    let mut state_breach = None;
    if m.min_free_collateral_quote_lots > 0
        && (post.free_collateral_quote_lots as i128) < m.min_free_collateral_quote_lots as i128
    {
        state_breach = Some(Breach::new(
            Rule::FreeCollateral,
            post.free_collateral_quote_lots as i128,
            m.min_free_collateral_quote_lots as i128,
        ));
    }
    if state_breach.is_none()
        && (post.collateral_quote_lots as i128) < m.min_collateral_quote_lots as i128
    {
        state_breach = Some(Breach::new(
            Rule::CollateralFloor,
            post.collateral_quote_lots as i128,
            m.min_collateral_quote_lots as i128,
        ));
    }
    if state_breach.is_none()
        && m.max_maintenance_margin_quote_lots != DISABLED_MAX
        && post.maintenance_margin_quote_lots > m.max_maintenance_margin_quote_lots
    {
        state_breach = Some(Breach::new(
            Rule::MaintenanceCap,
            post.maintenance_margin_quote_lots as i128,
            m.max_maintenance_margin_quote_lots as i128,
        ));
    }

    if let Some(breach) = state_breach {
        if !risk_reducing {
            return Err(breach);
        }
        return Ok(MarginOutcome {
            risk_reducing,
            state_exception: true,
            collateral_drop,
        });
    }

    Ok(MarginOutcome {
        risk_reducing,
        state_exception: false,
        collateral_drop,
    })
}
