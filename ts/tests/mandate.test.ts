import { describe, expect, it } from "vitest";

import {
  decodeMandate,
  encodeMandate,
  mandateIsExpired,
  mandateRemainingOrders,
} from "../src/mandate.js";
import { MAX_U64 } from "../src/constants.js";
import { VECTORS } from "./vectors.js";

const mandateBytes = new Uint8Array(Buffer.from(VECTORS.mandate, "hex"));

describe("Mandate Borsh codec", () => {
  it("decodes the Rust vector", () => {
    const mandate = decodeMandate(mandateBytes);
    expect(mandate.owner.toBuffer()).toEqual(Buffer.alloc(32, 1));
    expect(mandate.agent.toBuffer()).toEqual(Buffer.alloc(32, 2));
    expect(mandate.traderAccount.toBuffer()).toEqual(Buffer.alloc(32, 3));
    expect(mandate.orderbook.toBuffer()).toEqual(Buffer.alloc(32, 4));
    expect(mandate.assetId).toBe(7);
    expect(mandate.paused).toBe(0);
    expect(mandate.expiresAtSlot).toBe(1_000n);
    expect(mandate.maxBaseLotsPerOrder).toBe(10n);
    expect(mandate.maxBuyPriceTicks).toBe(101n);
    expect(mandate.minSellPriceTicks).toBe(100n);
    expect(mandate.minSlotsBetweenOrders).toBe(5n);
    expect(mandate.maxOrdersTotal).toBe(10n);
    expect(mandate.ordersUsed).toBe(0n);
    expect(mandate.lastOrderSlot).toBe(0n);
    expect(mandate.minFreeCollateralQuoteLots).toBe(10n);
    expect(mandate.minCollateralQuoteLots).toBe(20n);
    expect(mandate.maxMaintenanceMarginQuoteLots).toBe(100n);
    expect(mandate.maxCollateralDropQuoteLots).toBe(5n);
    expect(mandate.maxNetExposureBaseLots).toBe(50n);
    expect(mandate.reduceOnly).toBe(0);
    expect(mandate.allowFlip).toBe(0);
    expect(mandate.bump).toBe(255);
    expect(mandate.guardBump).toBe(254);
  });

  it("round-trips to the exact Rust bytes", () => {
    const mandate = decodeMandate(mandateBytes);
    expect(Buffer.from(encodeMandate(mandate)).toString("hex")).toBe(VECTORS.mandate);
  });

  it("computes expiry and remaining orders", () => {
    const mandate = decodeMandate(mandateBytes);
    expect(mandateIsExpired(mandate, 1_000)).toBe(false);
    expect(mandateIsExpired(mandate, 1_001)).toBe(true);
    expect(mandateRemainingOrders(mandate)).toBe(10n);
    expect(mandateRemainingOrders({ ...mandate, ordersUsed: 10n })).toBe(0n);
    expect(
      mandateRemainingOrders({ ...mandate, maxOrdersTotal: MAX_U64, ordersUsed: 123n }),
    ).toBeNull();
  });

  it("rejects malformed data", () => {
    expect(() => decodeMandate(mandateBytes.subarray(1))).toThrow(/length/i);
    const badDisc = new Uint8Array(mandateBytes);
    badDisc[0] = 0;
    expect(() => decodeMandate(badDisc)).toThrow(/discriminator/i);
  });
});
