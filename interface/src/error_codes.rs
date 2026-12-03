//! Stable custom error codes returned by the TETHERLINE program.
//!
//! Values are part of the public interface: the SDK and MCP revert decoder map
//! these codes back to human-readable rules.

pub const INVALID_INSTRUCTION: u32 = 6000;
pub const UNAUTHORIZED: u32 = 6001;
pub const WRONG_AGENT: u32 = 6002;
pub const PAUSED: u32 = 6003;
pub const EXPIRED: u32 = 6004;
pub const TRADER_MISMATCH: u32 = 6005;
pub const ORDERBOOK_MISMATCH: u32 = 6006;
pub const WRONG_PROGRAM: u32 = 6007;
pub const INVALID_CONFIG: u32 = 6008;
pub const INVALID_CORRIDOR: u32 = 6009;
pub const SIZE_TOO_LARGE: u32 = 6010;
pub const MAX_BUY_PRICE: u32 = 6011;
pub const MIN_SELL_PRICE: u32 = 6012;
pub const COOLDOWN_ACTIVE: u32 = 6013;
pub const ORDER_LIMIT_REACHED: u32 = 6014;
pub const SLOT_INVALID: u32 = 6015;
pub const MIN_FILL_INVALID: u32 = 6016;
pub const WRONG_SPLINE_COLLECTION: u32 = 6017;
pub const WRONG_GLOBAL_TRADER_INDEX: u32 = 6018;
pub const WRONG_ACTIVE_TRADER_BUFFER: u32 = 6019;
pub const MISSING_RETURN_DATA: u32 = 6020;
pub const WRONG_RETURN_PROGRAM: u32 = 6021;
pub const RESTING_REMAINDER: u32 = 6022;
pub const LIQUIDATABLE: u32 = 6023;
pub const COLLATERAL_DROP: u32 = 6024;
pub const FREE_COLLATERAL_FLOOR: u32 = 6025;
pub const COLLATERAL_FLOOR: u32 = 6026;
pub const MAINTENANCE_CAP: u32 = 6027;
pub const NOT_RISK_REDUCING: u32 = 6028;
pub const NET_EXPOSURE_CAP: u32 = 6029;
pub const REDUCE_ONLY_VIOLATION: u32 = 6030;
pub const FLIP_NOT_ALLOWED: u32 = 6031;
pub const MATH_OVERFLOW: u32 = 6032;
pub const GUARD_MISMATCH: u32 = 6033;
pub const TRADER_NOT_PHOENIX: u32 = 6034;
pub const ORDERBOOK_NOT_PHOENIX: u32 = 6035;
pub const CPI_FAILED: u32 = 6036;
pub const ACCOUNT_MISMATCH: u32 = 6037;
pub const INVALID_PDA: u32 = 6038;
pub const POSITION_READ_FAILED: u32 = 6039;
pub const ACCOUNT_BORROW: u32 = 6040;
pub const PRICE_ZERO: u32 = 6041;
pub const TOO_MANY_CPI_ACCOUNTS: u32 = 6042;
pub const MANDATE_NOT_INITIALIZED: u32 = 6043;
pub const MANDATE_ALREADY_INITIALIZED: u32 = 6044;

/// Human-readable name for a custom error code.
pub fn name(code: u32) -> Option<&'static str> {
    Some(match code {
        INVALID_INSTRUCTION => "InvalidInstruction",
        UNAUTHORIZED => "Unauthorized",
        WRONG_AGENT => "WrongAgent",
        PAUSED => "Paused",
        EXPIRED => "Expired",
        TRADER_MISMATCH => "TraderMismatch",
        ORDERBOOK_MISMATCH => "OrderbookMismatch",
        WRONG_PROGRAM => "WrongProgram",
        INVALID_CONFIG => "InvalidConfig",
        INVALID_CORRIDOR => "InvalidCorridor",
        SIZE_TOO_LARGE => "SizeTooLarge",
        MAX_BUY_PRICE => "MaxBuyPrice",
        MIN_SELL_PRICE => "MinSellPrice",
        COOLDOWN_ACTIVE => "CooldownActive",
        ORDER_LIMIT_REACHED => "OrderLimitReached",
        SLOT_INVALID => "SlotInvalid",
        MIN_FILL_INVALID => "MinFillInvalid",
        WRONG_SPLINE_COLLECTION => "WrongSplineCollection",
        WRONG_GLOBAL_TRADER_INDEX => "WrongGlobalTraderIndex",
        WRONG_ACTIVE_TRADER_BUFFER => "WrongActiveTraderBuffer",
        MISSING_RETURN_DATA => "MissingReturnData",
        WRONG_RETURN_PROGRAM => "WrongReturnProgram",
        RESTING_REMAINDER => "RestingRemainder",
        LIQUIDATABLE => "Liquidatable",
        COLLATERAL_DROP => "CollateralDrop",
        FREE_COLLATERAL_FLOOR => "FreeCollateralFloor",
        COLLATERAL_FLOOR => "CollateralFloor",
        MAINTENANCE_CAP => "MaintenanceCap",
        NOT_RISK_REDUCING => "NotRiskReducing",
        NET_EXPOSURE_CAP => "NetExposureCap",
        REDUCE_ONLY_VIOLATION => "ReduceOnlyViolation",
        FLIP_NOT_ALLOWED => "FlipNotAllowed",
        MATH_OVERFLOW => "MathOverflow",
        GUARD_MISMATCH => "GuardMismatch",
        TRADER_NOT_PHOENIX => "TraderNotPhoenix",
        ORDERBOOK_NOT_PHOENIX => "OrderbookNotPhoenix",
        CPI_FAILED => "CpiFailed",
        ACCOUNT_MISMATCH => "AccountMismatch",
        INVALID_PDA => "InvalidPda",
        POSITION_READ_FAILED => "PositionReadFailed",
        ACCOUNT_BORROW => "AccountBorrow",
        PRICE_ZERO => "PriceZero",
        TOO_MANY_CPI_ACCOUNTS => "TooManyCpiAccounts",
        MANDATE_NOT_INITIALIZED => "MandateNotInitialized",
        MANDATE_ALREADY_INITIALIZED => "MandateAlreadyInitialized",
        _ => return None,
    })
}
