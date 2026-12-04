import { describe, expect, it } from "vitest";

import {
  absBigInt,
  deltaBigInt,
  isExpiredAt,
  maxBigInt,
  remainingSlots,
  safeChartNumber,
} from "@/lib/exact";
import { MAX_U64, formatQuoteLots, ratioPercent } from "@/lib/format";

describe("exact quantity arithmetic", () => {
  it("keeps values above Number.MAX_SAFE_INTEGER exact", () => {
    expect(absBigInt(MAX_U64)).toBe(18446744073709551615n);
    expect(absBigInt("-18446744073709551615")).toBe(18446744073709551615n);
    expect(
      deltaBigInt(MAX_U64, (18446744073709551615n - 1n).toString()),
    ).toBe(-1n);
    expect(formatQuoteLots(MAX_U64, 6)).toBe("18,446,744,073,709.551615");
    expect(ratioPercent(MAX_U64, MAX_U64)).toBe(100);
  });

  it("refuses unsafe chart geometry instead of silently rounding", () => {
    expect(safeChartNumber("9007199254740991", 0)).toBe(9007199254740991);
    expect(safeChartNumber("9007199254740992", 0)).toBeNull();
    expect(safeChartNumber(MAX_U64, 6)).toBeNull();
    expect(safeChartNumber("10000000000000", 6)).toBe(10000000);
    expect(safeChartNumber("100", 19)).toBeNull();
  });

  it("computes remaining mandate slots without an elapsed-life percentage", () => {
    expect(remainingSlots("200", "100000")).toBe(99800n);
    expect(remainingSlots("100000", "100000")).toBe(0n);
    expect(remainingSlots("100001", "100000")).toBe(0n);
    expect(isExpiredAt("99999", "100000")).toBe(false);
    expect(isExpiredAt("100000", "100000")).toBe(true);
    expect(isExpiredAt("100001", "100000")).toBe(true);
    expect(maxBigInt([0n, 5n, 2n])).toBe(5n);
  });

  it("handles negative base-lot positions and zero denominators", () => {
    expect(absBigInt("-25")).toBe(25n);
    expect(ratioPercent("0", "0")).toBeNull();
    expect(safeChartNumber("-25", 0)).toBe(-25);
  });
});
