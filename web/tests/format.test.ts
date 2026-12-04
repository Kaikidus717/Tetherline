import { describe, expect, it } from "vitest";

import {
  MAX_U64,
  displayLimit,
  formatInteger,
  formatQuoteLots,
  formatQuoteLotsSigned,
  isU64Max,
  ratioPercent,
  toBigInt,
} from "@/lib/format";

describe("format", () => {
  it("formats integer strings without Number precision loss", () => {
    expect(formatInteger("18446744073709551615")).toBe("18,446,744,073,709,551,615");
    expect(formatInteger(100500)).toBe("100,500");
    expect(formatInteger(-250000)).toBe("-250,000");
  });

  it("formats signed quote lots using fixture decimals", () => {
    expect(formatQuoteLots("10000000000000", 6)).toBe("10,000,000");
    expect(formatQuoteLots("9999999982412", 6)).toBe("9,999,999.982412");
    expect(formatQuoteLotsSigned("-250000", 6)).toBe("-0.25");
    expect(formatQuoteLotsSigned("250000", 6)).toBe("+0.25");
  });

  it("computes utilisation only from actual numerator/denominator values", () => {
    expect(ratioPercent("5", "100")).toBe(5);
    expect(ratioPercent("1", "3")).toBe(33.3);
    expect(ratioPercent("0", "0")).toBeNull();
  });

  it("recognises the disabled u64 sentinel", () => {
    expect(isU64Max(MAX_U64)).toBe(true);
    expect(displayLimit(MAX_U64)).toBe("Unlimited");
    expect(displayLimit("100")).toBe("100");
    expect(toBigInt(42)).toBe(42n);
  });
});
