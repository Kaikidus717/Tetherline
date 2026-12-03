//! Structured decoding of `TETHERLINE_*` logs and custom error codes.

use tetherline_interface::error_codes;

/// One `TETHERLINE_<RULE> actual=... limit=...` log line.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct RuleLog {
    pub rule: String,
    pub actual: Option<i128>,
    pub limit: Option<i128>,
}

/// A custom program error plus the first matching rule log and a suggestion.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DecodedRevert {
    pub code: u32,
    pub name: &'static str,
    pub rule: Option<RuleLog>,
    pub suggestion: &'static str,
}

/// Human-readable name for a custom error code.
pub fn decode_error(code: u32) -> Option<&'static str> {
    error_codes::name(code)
}

/// Parse every `TETHERLINE_*` line in a transaction log.
pub fn decode_logs(logs: &[String]) -> Vec<RuleLog> {
    logs.iter()
        .filter_map(|line| parse_rule_log(line))
        .collect()
}

/// Combine a custom error code with the most relevant log.
pub fn decode_revert(code: u32, logs: &[String]) -> DecodedRevert {
    let name = decode_error(code).unwrap_or("UnknownTetherlineError");
    let rule = decode_logs(logs).into_iter().next();
    DecodedRevert {
        code,
        name,
        rule,
        suggestion: suggestion_for(name),
    }
}

fn parse_rule_log(line: &str) -> Option<RuleLog> {
    let marker = line.find("TETHERLINE_")?;
    let body = &line[marker + "TETHERLINE_".len()..];
    let mut parts = body.split_whitespace();
    let rule = parts.next()?.to_string();
    let mut actual = None;
    let mut limit = None;
    for token in parts {
        if let Some(value) = token.strip_prefix("actual=") {
            actual = value.parse().ok();
        } else if let Some(value) = token.strip_prefix("limit=") {
            limit = value.parse().ok();
        }
    }
    Some(RuleLog {
        rule,
        actual,
        limit,
    })
}

fn suggestion_for(name: &str) -> &'static str {
    match name {
        "SizeTooLarge" => "Reduce num_base_lots to the mandate's per-order cap.",
        "MaxBuyPrice" => "Lower price_in_ticks to the mandate's buy ceiling.",
        "MinSellPrice" => "Raise price_in_ticks to the mandate's sell floor.",
        "PriceZero" => "Set an explicit non-zero limit price inside the corridor.",
        "CooldownActive" => "Wait for min_slots_between_orders before retrying.",
        "OrderLimitReached" => "The session order cap is used; ask the owner for a new mandate.",
        "Expired" => "The mandate expired; ask the owner to extend expires_at_slot.",
        "LastValidSlot" => "Use last_valid_slot == 0 or a slot inside the mandate window.",
        "Paused" => "The owner paused the mandate.",
        "WrongAgent" => "Sign with the mandate's agent key.",
        "NetExposureCap" => "Reduce size, or unwind the existing position first.",
        "ReduceOnlyViolation" => "This mandate is reduce-only; shrink the existing position.",
        "FlipNotAllowed" => {
            "Unwind before opening the opposite side, or ask the owner to allow flips."
        }
        "Liquidatable" => "Reduce exposure; the resulting state would be liquidatable.",
        "CollateralDrop" => "Reduce size or improve the limit price.",
        "FreeCollateralFloor" | "CollateralFloor" | "MaintenanceCap" => {
            "Reduce exposure or add collateral before retrying."
        }
        "RestingRemainder" => "Unexpected IOC remainder; report this transaction.",
        "TraderMismatch" | "OrderbookMismatch" | "WrongProgram" => {
            "Check the mandate's trader/orderbook and the Phoenix program accounts."
        }
        "GuardMismatch" => "Use the guard PDA derived from the mandate's trader account.",
        _ => "Inspect the TETHERLINE logs for actual/limit numbers.",
    }
}
