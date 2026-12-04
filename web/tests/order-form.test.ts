import { describe, expect, it } from "vitest";

import {
  defaultOrderValues,
  orderFormSchema,
  toOrderRequest,
} from "@/lib/order-form";

const valid = {
  side: "bid" as const,
  numBaseLots: "5",
  priceInTicks: "100500",
  matchLimit: "10",
  minBaseLotsToFill: "1",
  lastValidSlot: "0",
};

describe("order form", () => {
  it("accepts the supported sandbox order shape", () => {
    expect(orderFormSchema.safeParse(valid).success).toBe(true);
  });

  it("rejects zero size, zero price, and non-numeric fields", () => {
    expect(orderFormSchema.safeParse({ ...valid, numBaseLots: "0" }).success).toBe(false);
    expect(orderFormSchema.safeParse({ ...valid, priceInTicks: "0" }).success).toBe(false);
    expect(orderFormSchema.safeParse({ ...valid, priceInTicks: "abc" }).success).toBe(false);
    expect(orderFormSchema.safeParse({ ...valid, matchLimit: "100001" }).success).toBe(false);
  });

  it("converts form strings to the typed API request", () => {
    expect(toOrderRequest(valid)).toEqual({
      side: "bid",
      numBaseLots: 5,
      priceInTicks: "100500",
      matchLimit: 10,
      minBaseLotsToFill: 1,
      lastValidSlot: 0,
    });
  });

  it("uses the actual session market defaults", () => {
    const defaults = defaultOrderValues({
      market: {
        defaultBidPriceTicks: "100500",
        defaultAskPriceTicks: "99500",
      },
    } as never);
    expect(defaults.priceInTicks).toBe("100500");
    expect(defaults.side).toBe("bid");
  });
});
