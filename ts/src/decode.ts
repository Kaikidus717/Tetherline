// Structured decoding of TETHERLINE logs, custom error codes, and suggestions.

export interface RuleLog {
  rule: string;
  actual?: bigint;
  limit?: bigint;
}

export interface TetherlineOkLog {
  side: number;
  size: bigint;
  price: bigint;
  baseIn: bigint;
  baseOut: bigint;
  quoteIn: bigint;
  quoteOut: bigint;
  preCollateral: bigint;
  postCollateral: bigint;
  preFree: bigint;
  postFree: bigint;
  preMaint: bigint;
  postMaint: bigint;
  liquidatable: number;
  drop: bigint;
  riskReducing: number;
  stateException: number;
  ordersUsed: bigint;
  lastSlot: bigint;
}

export interface ParsedTetherlineLogs {
  ok?: TetherlineOkLog;
  breaches: RuleLog[];
}

export interface TetherlineRefusal {
  code?: number;
  name: string;
  rule?: string;
  actual?: bigint;
  limit?: bigint;
  suggestion: string;
  message: string;
}

/** Custom program error codes (interface/src/error_codes.rs). */
export const TETHERLINE_ERROR_NAMES: Readonly<Record<number, string>> = {
  6000: "InvalidInstruction",
  6001: "Unauthorized",
  6002: "WrongAgent",
  6003: "Paused",
  6004: "Expired",
  6005: "TraderMismatch",
  6006: "OrderbookMismatch",
  6007: "WrongProgram",
  6008: "InvalidConfig",
  6009: "InvalidCorridor",
  6010: "SizeTooLarge",
  6011: "MaxBuyPrice",
  6012: "MinSellPrice",
  6013: "CooldownActive",
  6014: "OrderLimitReached",
  6015: "SlotInvalid",
  6016: "MinFillInvalid",
  6017: "WrongSplineCollection",
  6018: "WrongGlobalTraderIndex",
  6019: "WrongActiveTraderBuffer",
  6020: "MissingReturnData",
  6021: "WrongReturnProgram",
  6022: "RestingRemainder",
  6023: "Liquidatable",
  6024: "CollateralDrop",
  6025: "FreeCollateralFloor",
  6026: "CollateralFloor",
  6027: "MaintenanceCap",
  6028: "NotRiskReducing",
  6029: "NetExposureCap",
  6030: "ReduceOnlyViolation",
  6031: "FlipNotAllowed",
  6032: "MathOverflow",
  6033: "GuardMismatch",
  6034: "TraderNotPhoenix",
  6035: "OrderbookNotPhoenix",
  6036: "CpiFailed",
  6037: "AccountMismatch",
  6038: "InvalidPda",
  6039: "PositionReadFailed",
  6040: "AccountBorrow",
  6041: "PriceZero",
  6042: "TooManyCpiAccounts",
  6043: "MandateNotInitialized",
  6044: "MandateAlreadyInitialized",
};

export function tetherlineErrorName(code: number | undefined): string | undefined {
  return code === undefined ? undefined : TETHERLINE_ERROR_NAMES[code];
}

export function suggestionFor(name: string, rule?: string): string {
  switch (name) {
    case "SizeTooLarge":
      return "Reduce numBaseLots to the mandate's per-order cap.";
    case "MaxBuyPrice":
      return "Lower priceInTicks to the mandate's buy ceiling.";
    case "MinSellPrice":
      return "Raise priceInTicks to the mandate's sell floor.";
    case "PriceZero":
      return "Set an explicit non-zero limit price inside the corridor.";
    case "CooldownActive":
      return "Wait for minSlotsBetweenOrders before retrying.";
    case "OrderLimitReached":
      return "The session order cap is used; ask the owner for a new mandate.";
    case "Expired":
      return "The mandate expired; ask the owner to extend expiresAtSlot.";
    case "SlotInvalid":
      return "Use lastValidSlot 0 or a slot inside the mandate window.";
    case "Paused":
      return "The owner paused the mandate.";
    case "WrongAgent":
      return "Sign with the mandate's agent key.";
    case "NetExposureCap":
      return "Reduce size, or unwind the existing position first.";
    case "ReduceOnlyViolation":
      return "This mandate is reduce-only; shrink the existing position.";
    case "FlipNotAllowed":
      return "Unwind before opening the opposite side, or ask the owner to allow flips.";
    case "Liquidatable":
      return "Reduce exposure; the resulting state would be liquidatable.";
    case "CollateralDrop":
      return "Reduce size or improve the limit price.";
    case "FreeCollateralFloor":
    case "CollateralFloor":
    case "MaintenanceCap":
      return "Reduce exposure or add collateral before retrying.";
    case "RestingRemainder":
      return "Unexpected IOC remainder; report this transaction.";
    case "TraderMismatch":
    case "OrderbookMismatch":
    case "WrongProgram":
      return "Check the mandate's trader/orderbook and the Phoenix program accounts.";
    case "GuardMismatch":
      return "Use the guard PDA derived from the mandate's trader account.";
    default:
      return rule
        ? `The order violated ${rule}; inspect actual/limit and retry within the mandate.`
        : "Inspect the TETHERLINE logs for actual/limit numbers.";
  }
}

function toBigInt(value: string | undefined): bigint {
  return BigInt(value ?? "0");
}

function tetherlineBody(line: string): string | undefined {
  const marker = "TETHERLINE_";
  const index = line.indexOf(marker);
  return index < 0 ? undefined : line.slice(index + marker.length);
}

export function parseTetherlineLogs(logs: readonly string[]): ParsedTetherlineLogs {
  const breaches: RuleLog[] = [];
  let ok: TetherlineOkLog | undefined;

  for (const line of logs) {
    const body = tetherlineBody(line);
    if (!body) continue;
    const tokens = body.trim().split(/\s+/);
    const label = tokens.shift() ?? "";

    if (label === "OK") {
      const values = new Map<string, string>();
      for (const token of tokens) {
        const [key, ...rest] = token.split("=");
        if (key && rest.length > 0) values.set(key, rest.join("="));
      }
      ok = {
        side: Number(values.get("side") ?? 0),
        size: toBigInt(values.get("size")),
        price: toBigInt(values.get("price")),
        baseIn: toBigInt(values.get("base_in")),
        baseOut: toBigInt(values.get("base_out")),
        quoteIn: toBigInt(values.get("quote_in")),
        quoteOut: toBigInt(values.get("quote_out")),
        preCollateral: toBigInt(values.get("pre_collateral")),
        postCollateral: toBigInt(values.get("post_collateral")),
        preFree: toBigInt(values.get("pre_free")),
        postFree: toBigInt(values.get("post_free")),
        preMaint: toBigInt(values.get("pre_maint")),
        postMaint: toBigInt(values.get("post_maint")),
        liquidatable: Number(values.get("liquidatable") ?? 0),
        drop: toBigInt(values.get("drop")),
        riskReducing: Number(values.get("risk_reducing") ?? 0),
        stateException: Number(values.get("state_exception") ?? 0),
        ordersUsed: toBigInt(values.get("orders_used")),
        lastSlot: toBigInt(values.get("last_slot")),
      };
      continue;
    }

    const breach: RuleLog = { rule: label };
    for (const token of tokens) {
      const [key, value] = token.split("=");
      if (key === "actual" && value !== undefined) breach.actual = BigInt(value);
      if (key === "limit" && value !== undefined) breach.limit = BigInt(value);
    }
    breaches.push(breach);
  }

  return { ok, breaches };
}

/** Extract a Solana custom error code from simulation/send errors. */
export function decodeErrorCode(error: unknown): number | undefined {
  if (error === null || error === undefined) return undefined;
  if (typeof error === "number") return error;
  if (typeof error === "string") {
    const hex = /custom program error: 0x([0-9a-f]+)/i.exec(error);
    if (hex) return Number.parseInt(hex[1]!, 16);
    const custom = /Custom\((\d+)\)/.exec(error);
    if (custom) return Number(custom[1]);
    return undefined;
  }
  if (typeof error === "object") {
    const obj = error as Record<string, unknown>;
    if ("transactionError" in obj) {
      const nested = decodeErrorCode(obj.transactionError);
      if (nested !== undefined) return nested;
    }
    if ("InstructionError" in obj && Array.isArray(obj.InstructionError)) {
      const nested = decodeErrorCode(obj.InstructionError[1]);
      if (nested !== undefined) return nested;
    }
    if ("Custom" in obj) {
      const value = obj.Custom;
      if (typeof value === "number") return value;
      if (typeof value === "string" && /^\d+$/.test(value)) return Number(value);
    }
    if ("err" in obj) return decodeErrorCode(obj.err);
  }
  return undefined;
}

/** Pull logs out of a web3.js `SendTransactionError`-like object. */
export function extractErrorLogs(error: unknown): string[] {
  if (error && typeof error === "object") {
    const obj = error as Record<string, unknown>;
    if (Array.isArray(obj.logs)) {
      return obj.logs.filter((line): line is string => typeof line === "string");
    }
    if (obj.transactionError) {
      const nested = extractErrorLogs(obj.transactionError);
      if (nested.length > 0) return nested;
    }
  }
  return [];
}

export function refusalFrom(error: unknown, logs: readonly string[]): TetherlineRefusal {
  const parsed = parseTetherlineLogs(logs);
  const code = decodeErrorCode(error);
  const breach = parsed.breaches[0];
  const name =
    tetherlineErrorName(code) ??
    (breach ? `Tetherline${breach.rule}` : "TetherlineRefused");
  const detail =
    typeof error === "string"
      ? error
      : error && typeof error === "object"
        ? JSON.stringify(error)
        : String(error ?? "unknown error");
  const message = breach
    ? `${breach.rule} actual=${breach.actual ?? "?"} limit=${breach.limit ?? "?"}`
    : detail;
  let suggestion = suggestionFor(name, breach?.rule);
  if (!breach && detail.includes("IncorrectAuthority")) {
    suggestion =
      "The guard is not Phoenix's position authority. The owner must send DelegateTrader to the guard first.";
  }
  return {
    code,
    name,
    rule: breach?.rule,
    actual: breach?.actual,
    limit: breach?.limit,
    suggestion,
    message,
  };
}

