import { describe, expect, it } from "vitest";

import {
  decodeErrorCode,
  parseTetherlineLogs,
  refusalFrom,
  TETHERLINE_ERROR_NAMES,
} from "../src/decode.js";

const OK_LOG =
  "Program log: TETHERLINE_OK side=0 size=5 price=100500 base_in=0 base_out=5 quote_in=50267588 quote_out=0 pre_collateral=10000000000000 post_collateral=9999999982412 pre_free=10000000000000 post_free=9999997232412 pre_maint=0 post_maint=1675000 liquidatable=0 drop=17588 risk_reducing=0 state_exception=0 orders_used=1 last_slot=200";

const SIZE_LOG = "Program log: TETHERLINE_SIZE actual=26 limit=25";

describe("TETHERLINE log/error decoding", () => {
  it("parses the real successful fill log", () => {
    const parsed = parseTetherlineLogs([OK_LOG]);
    expect(parsed.breaches).toEqual([]);
    expect(parsed.ok).toBeDefined();
    expect(parsed.ok!.size).toBe(5n);
    expect(parsed.ok!.price).toBe(100_500n);
    expect(parsed.ok!.baseOut).toBe(5n);
    expect(parsed.ok!.quoteIn).toBe(50_267_588n);
    expect(parsed.ok!.postCollateral).toBe(9_999_999_982_412n);
    expect(parsed.ok!.drop).toBe(17_588n);
    expect(parsed.ok!.ordersUsed).toBe(1n);
    expect(parsed.ok!.lastSlot).toBe(200n);
  });

  it("parses a rule breach with actual/limit", () => {
    const parsed = parseTetherlineLogs([SIZE_LOG]);
    expect(parsed.ok).toBeUndefined();
    expect(parsed.breaches).toEqual([{ rule: "SIZE", actual: 26n, limit: 25n }]);
  });

  it("maps custom codes and builds a structured refusal", () => {
    expect(decodeErrorCode({ InstructionError: [1, { Custom: 6010 }] })).toBe(6010);
    expect(decodeErrorCode("custom program error: 0x1777")).toBe(6007);
    expect(TETHERLINE_ERROR_NAMES[6027]).toBe("MaintenanceCap");

    const refusal = refusalFrom({ InstructionError: [1, { Custom: 6010 }] }, [SIZE_LOG]);
    expect(refusal.code).toBe(6010);
    expect(refusal.name).toBe("SizeTooLarge");
    expect(refusal.rule).toBe("SIZE");
    expect(refusal.actual).toBe(26n);
    expect(refusal.limit).toBe(25n);
    expect(refusal.suggestion).toContain("Reduce numBaseLots");
  });

  it("returns a generic refusal when no TETHERLINE log exists", () => {
    const refusal = refusalFrom({ InstructionError: [1, "IncorrectAuthority"] }, []);
    expect(refusal.code).toBeUndefined();
    expect(refusal.name).toBe("TetherlineRefused");
    expect(refusal.suggestion).toContain("DelegateTrader");
  });
});
