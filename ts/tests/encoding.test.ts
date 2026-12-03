import { describe, expect, it } from "vitest";
import { PublicKey } from "@solana/web3.js";

import {
  buildCloseMandateInstruction,
  buildDelegateToGuardInstruction,
  buildDelegateTraderInstruction,
  buildGuardedOrderInstruction,
  buildOpenMandateInstruction,
  buildUpdateMandateInstruction,
  type OpenMandateArgs,
  type UpdateMandateArgs,
} from "../src/instructions.js";
import { DEFAULT_ADDRESSES } from "../src/constants.js";
import { guardPda, mandatePda } from "../src/pda.js";
import { VECTORS } from "./vectors.js";

const pk = (byte: number): PublicKey => new PublicKey(new Uint8Array(32).fill(byte));
const hex = (data: Uint8Array): string => Buffer.from(data).toString("hex");

const openArgs = (): OpenMandateArgs => ({
  portfolioIndex: 0,
  subaccountIndex: 1,
  agent: pk(2),
  orderbook: pk(3),
  expiresAtSlot: 1_000n,
  maxBaseLotsPerOrder: 10n,
  maxBuyPriceTicks: 101n,
  minSellPriceTicks: 100n,
  minSlotsBetweenOrders: 5n,
  maxOrdersTotal: 10n,
  minFreeCollateralQuoteLots: 10n,
  minCollateralQuoteLots: 20n,
  maxMaintenanceMarginQuoteLots: 100n,
  maxCollateralDropQuoteLots: 5n,
  maxNetExposureBaseLots: 50n,
  reduceOnly: 0,
  allowFlip: 0,
});

const updateArgs = (): UpdateMandateArgs => ({
  agent: pk(4),
  paused: 0,
  expiresAtSlot: 2_000n,
  maxBaseLotsPerOrder: 20n,
  minSlotsBetweenOrders: 0n,
  maxOrdersTotal: 100n,
  minFreeCollateralQuoteLots: 11n,
  maxNetExposureBaseLots: 60n,
  reduceOnly: 1,
  allowFlip: 0,
});

describe("TETHERLINE instruction encoding", () => {
  it("open_mandate matches the Rust Borsh vector and account order", () => {
    const trader = pk(5);
    const ix = buildOpenMandateInstruction({
      owner: pk(1),
      traderAccount: trader,
      orderbook: pk(3),
      args: openArgs(),
    });
    expect(ix.programId.toBase58()).toBe(DEFAULT_ADDRESSES.programId.toBase58());
    expect(hex(ix.data)).toBe(VECTORS.open);
    expect(ix.keys.map((key) => key.pubkey.toBase58())).toEqual([
      pk(1).toBase58(),
      trader.toBase58(),
      pk(3).toBase58(),
      mandatePda(trader)[0].toBase58(),
      guardPda(trader)[0].toBase58(),
      "11111111111111111111111111111111",
    ]);
    expect(ix.keys[0]).toMatchObject({ isSigner: true, isWritable: true });
    expect(ix.keys[3]).toMatchObject({ isSigner: false, isWritable: true });
    expect(ix.keys[4]).toMatchObject({ isSigner: false, isWritable: true });
  });

  it("update_mandate matches the Rust Borsh vector", () => {
    const ix = buildUpdateMandateInstruction({
      owner: pk(1),
      mandate: pk(9),
      args: updateArgs(),
    });
    expect(hex(ix.data)).toBe(VECTORS.update);
    expect(ix.keys.map((key) => key.pubkey.toBase58())).toEqual([
      pk(1).toBase58(),
      pk(9).toBase58(),
    ]);
    expect(ix.keys[0].isSigner).toBe(true);
  });

  it("guarded_order matches the Rust Borsh vector and 13-account order", () => {
    const trader = pk(3);
    const orderbook = pk(4);
    const ix = buildGuardedOrderInstruction({
      agent: pk(2),
      traderAccount: trader,
      orderbook,
      args: {
        side: "bid",
        numBaseLots: 5n,
        priceInTicks: 100n,
        lastValidSlot: 900n,
        matchLimit: 10n,
        minBaseLotsToFill: 1n,
      },
    });
    expect(hex(ix.data)).toBe(VECTORS.order);
    expect(ix.keys).toHaveLength(
      11 + DEFAULT_ADDRESSES.globalTraderIndex.length + DEFAULT_ADDRESSES.activeTraderBuffer.length,
    );
    expect(ix.keys[0]).toMatchObject({ isSigner: true, isWritable: false });
    expect(ix.keys[1].pubkey.toBase58()).toBe(mandatePda(trader)[0].toBase58());
    expect(ix.keys[2].pubkey.toBase58()).toBe(guardPda(trader)[0].toBase58());
    expect(ix.keys[4].pubkey.toBase58()).toBe(DEFAULT_ADDRESSES.phoenixProgramId.toBase58());
    expect(ix.keys[10].pubkey.toBase58()).toBe(DEFAULT_ADDRESSES.hawkeyeProgramId.toBase58());
    expect(ix.keys[11].pubkey.toBase58()).toBe(
      DEFAULT_ADDRESSES.globalTraderIndex[0]!.toBase58(),
    );
    expect(ix.keys[12].pubkey.toBase58()).toBe(
      DEFAULT_ADDRESSES.activeTraderBuffer[0]!.toBase58(),
    );
  });

  it("close_mandate carries only the discriminator", () => {
    const ix = buildCloseMandateInstruction({
      owner: pk(1),
      mandate: pk(9),
      traderAccount: pk(3),
    });
    expect(hex(ix.data)).toBe(VECTORS.closeTag);
    expect(ix.keys).toHaveLength(6);
    expect(ix.keys[0]).toMatchObject({ isSigner: true, isWritable: true });
  });

  it("delegate_trader matches the Phoenix account order/discriminator", () => {
    const ix = buildDelegateTraderInstruction({
      owner: pk(1),
      traderAccount: pk(3),
      newAuthority: pk(4),
    });
    expect(ix.programId.toBase58()).toBe(DEFAULT_ADDRESSES.phoenixProgramId.toBase58());
    expect(hex(ix.data)).toBe("03a4c06a775b7ae0");
    expect(ix.keys.map((key) => key.pubkey.toBase58())).toEqual([
      DEFAULT_ADDRESSES.phoenixProgramId.toBase58(),
      DEFAULT_ADDRESSES.phoenixLogAuthority.toBase58(),
      DEFAULT_ADDRESSES.phoenixGlobalConfiguration.toBase58(),
      pk(1).toBase58(),
      pk(3).toBase58(),
      pk(4).toBase58(),
    ]);
    expect(ix.keys[3].isSigner).toBe(true);
  });

  it("delegate_to_guard derives the guard PDA", () => {
    const trader = pk(3);
    const ix = buildDelegateToGuardInstruction({ owner: pk(1), traderAccount: trader });
    expect(ix.keys[5]!.pubkey.toBase58()).toBe(guardPda(trader)[0].toBase58());
  });
});
