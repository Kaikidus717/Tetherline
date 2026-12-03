import { describe, expect, it } from "vitest";
import { PublicKey } from "@solana/web3.js";

import {
  activeTraderBufferHeaderPda,
  globalTraderIndexHeaderPda,
  guardPda,
  mandatePda,
  phoenixTraderPda,
  splineCollectionPda,
} from "../src/pda.js";
import { ATB_HEADER, GTI_HEADER, TAKER0_AUTHORITY, TAKER0_TRADER } from "./vectors.js";

describe("PDA derivation", () => {
  it("derives the fixture taker0 Phoenix trader account", () => {
    const [trader] = phoenixTraderPda(new PublicKey(TAKER0_AUTHORITY), 0, 0);
    expect(trader.toBase58()).toBe(TAKER0_TRADER);
  });

  it("derives the canonical GTI/ATB headers", () => {
    expect(globalTraderIndexHeaderPda().toBase58()).toBe(GTI_HEADER);
    expect(activeTraderBufferHeaderPda().toBase58()).toBe(ATB_HEADER);
  });

  it("derives distinct, deterministic mandate and guard PDAs", () => {
    const trader = new PublicKey(new Uint8Array(32).fill(3));
    const [mandateA, bumpA] = mandatePda(trader);
    const [mandateB] = mandatePda(trader);
    const [guard] = guardPda(trader);
    expect(mandateA.toBase58()).toBe(mandateB.toBase58());
    expect(mandateA.toBase58()).not.toBe(guard.toBase58());
    expect(bumpA).toBeGreaterThanOrEqual(0);
    expect(bumpA).toBeLessThanOrEqual(255);
  });

  it("derives the spline collection deterministically", () => {
    const orderbook = new PublicKey(new Uint8Array(32).fill(4));
    const [a] = splineCollectionPda(orderbook);
    const [b] = splineCollectionPda(orderbook);
    expect(a.toBase58()).toBe(b.toBase58());
  });
});
