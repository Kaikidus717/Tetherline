import { z } from "zod";

import type { OrderRequest, SessionInfo, Side } from "@/lib/api";

export const orderFormSchema = z.object({
  side: z.enum(["bid", "ask"]),
  numBaseLots: z
    .string()
    .regex(/^\d+$/, "Use a whole number of base lots.")
    .refine((value) => Number(value) > 0, "Size must be greater than zero.")
    .refine(
      (value) => Number(value) <= 1_000_000,
      "The sandbox permits at most 1,000,000 base lots.",
    ),
  priceInTicks: z
    .string()
    .regex(/^\d+$/, "Use a whole number of ticks.")
    .refine(
      (value) => /^\d+$/.test(value) && BigInt(value) > 0n,
      "Price must be greater than zero.",
    ),
  matchLimit: z
    .string()
    .regex(/^\d+$/, "Use a whole number.")
    .refine(
      (value) => Number(value) >= 1 && Number(value) <= 100_000,
      "Match limit must be between 1 and 100,000.",
    ),
  minBaseLotsToFill: z
    .string()
    .regex(/^\d+$/, "Use a whole number.")
    .refine(
      (value) => Number(value) >= 0 && Number(value) <= 1_000_000,
      "Minimum fill must be between 0 and 1,000,000 lots.",
    ),
  lastValidSlot: z
    .string()
    .regex(/^\d+$/, "Use a whole number of slots (0 disables).")
    .refine(
      (value) => Number.isSafeInteger(Number(value)),
      "Slot must be a safe integer.",
    ),
});

export type OrderFormValues = z.infer<typeof orderFormSchema>;

export function defaultOrderValues(session: SessionInfo | null): OrderFormValues {
  return {
    side: "bid",
    numBaseLots: "5",
    priceInTicks: session?.market.defaultBidPriceTicks ?? "",
    matchLimit: "10",
    minBaseLotsToFill: "1",
    lastValidSlot: "0",
  };
}

export function defaultPriceFor(session: SessionInfo | null, side: Side): string {
  if (!session) return "";
  return side === "bid"
    ? session.market.defaultBidPriceTicks
    : session.market.defaultAskPriceTicks;
}

export function toOrderRequest(values: OrderFormValues): OrderRequest {
  return {
    side: values.side,
    numBaseLots: Number(values.numBaseLots),
    priceInTicks: values.priceInTicks,
    matchLimit: Number(values.matchLimit),
    minBaseLotsToFill: Number(values.minBaseLotsToFill),
    lastValidSlot: Number(values.lastValidSlot),
  };
}

export function orderKey(request: OrderRequest | null): string {
  return request ? JSON.stringify(request) : "";
}
