import { PublicKey } from "@solana/web3.js";

import { BorshReader, BorshWriter } from "./borsh.js";
import {
  MANDATE_DISC,
  MANDATE_SPACE,
  MANDATE_VERSION,
  MAX_U64,
} from "./constants.js";

export interface Mandate {
  disc: bigint;
  version: number;
  owner: PublicKey;
  agent: PublicKey;
  traderAccount: PublicKey;
  orderbook: PublicKey;
  assetId: number;
  paused: number;
  expiresAtSlot: bigint;
  maxBaseLotsPerOrder: bigint;
  maxBuyPriceTicks: bigint;
  minSellPriceTicks: bigint;
  minSlotsBetweenOrders: bigint;
  maxOrdersTotal: bigint;
  ordersUsed: bigint;
  lastOrderSlot: bigint;
  minFreeCollateralQuoteLots: bigint;
  minCollateralQuoteLots: bigint;
  maxMaintenanceMarginQuoteLots: bigint;
  maxCollateralDropQuoteLots: bigint;
  maxNetExposureBaseLots: bigint;
  reduceOnly: number;
  allowFlip: number;
  bump: number;
  guardBump: number;
}

function readPubkey(reader: BorshReader): PublicKey {
  return new PublicKey(reader.bytes(32));
}

function writePubkey(writer: BorshWriter, value: PublicKey): void {
  writer.bytes(value.toBytes());
}

export function decodeMandate(data: Uint8Array): Mandate {
  if (data.length !== MANDATE_SPACE) {
    throw new Error(
      `invalid mandate length: expected ${MANDATE_SPACE}, got ${data.length}`,
    );
  }
  const reader = new BorshReader(data);
  const disc = reader.u64();
  if (disc !== MANDATE_DISC) {
    throw new Error("invalid mandate discriminator");
  }
  const version = reader.u8();
  if (version !== MANDATE_VERSION) {
    throw new Error(`unsupported mandate version: ${version}`);
  }
  const mandate: Mandate = {
    disc,
    version,
    owner: readPubkey(reader),
    agent: readPubkey(reader),
    traderAccount: readPubkey(reader),
    orderbook: readPubkey(reader),
    assetId: reader.u32(),
    paused: reader.u8(),
    expiresAtSlot: reader.u64(),
    maxBaseLotsPerOrder: reader.u64(),
    maxBuyPriceTicks: reader.u64(),
    minSellPriceTicks: reader.u64(),
    minSlotsBetweenOrders: reader.u64(),
    maxOrdersTotal: reader.u64(),
    ordersUsed: reader.u64(),
    lastOrderSlot: reader.u64(),
    minFreeCollateralQuoteLots: reader.u64(),
    minCollateralQuoteLots: reader.u64(),
    maxMaintenanceMarginQuoteLots: reader.u64(),
    maxCollateralDropQuoteLots: reader.u64(),
    maxNetExposureBaseLots: reader.u64(),
    reduceOnly: reader.u8(),
    allowFlip: reader.u8(),
    bump: reader.u8(),
    guardBump: reader.u8(),
  };
  if (reader.remaining !== 0) {
    throw new Error("trailing bytes in mandate account");
  }
  return mandate;
}

export function encodeMandate(mandate: Mandate): Uint8Array {
  const writer = new BorshWriter()
    .u64(mandate.disc)
    .u8(mandate.version);
  writePubkey(writer, mandate.owner);
  writePubkey(writer, mandate.agent);
  writePubkey(writer, mandate.traderAccount);
  writePubkey(writer, mandate.orderbook);
  writer
    .u32(mandate.assetId)
    .u8(mandate.paused)
    .u64(mandate.expiresAtSlot)
    .u64(mandate.maxBaseLotsPerOrder)
    .u64(mandate.maxBuyPriceTicks)
    .u64(mandate.minSellPriceTicks)
    .u64(mandate.minSlotsBetweenOrders)
    .u64(mandate.maxOrdersTotal)
    .u64(mandate.ordersUsed)
    .u64(mandate.lastOrderSlot)
    .u64(mandate.minFreeCollateralQuoteLots)
    .u64(mandate.minCollateralQuoteLots)
    .u64(mandate.maxMaintenanceMarginQuoteLots)
    .u64(mandate.maxCollateralDropQuoteLots)
    .u64(mandate.maxNetExposureBaseLots)
    .u8(mandate.reduceOnly)
    .u8(mandate.allowFlip)
    .u8(mandate.bump)
    .u8(mandate.guardBump);
  return writer.toUint8Array();
}

export function mandateIsExpired(mandate: Mandate, currentSlot: number | bigint): boolean {
  return BigInt(currentSlot) > mandate.expiresAtSlot;
}

/** `null` when the session cap is disabled (u64::MAX). */
export function mandateRemainingOrders(mandate: Mandate): bigint | null {
  if (mandate.maxOrdersTotal === MAX_U64) {
    return null;
  }
  return mandate.ordersUsed >= mandate.maxOrdersTotal
    ? 0n
    : mandate.maxOrdersTotal - mandate.ordersUsed;
}
