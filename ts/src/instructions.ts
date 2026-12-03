import { PublicKey, SystemProgram, TransactionInstruction } from "@solana/web3.js";

import { BorshWriter, concatBytes } from "./borsh.js";
import {
  mergeAddresses,
  DELEGATE_TRADER_DISC,
  TAGS,
  type TetherlineAddresses,
} from "./constants.js";
import { guardPda, mandatePda, splineCollectionPda } from "./pda.js";

export type Side = "bid" | "ask";

export interface OpenMandateArgs {
  portfolioIndex: number;
  subaccountIndex: number;
  agent: PublicKey;
  orderbook: PublicKey;
  expiresAtSlot: bigint;
  maxBaseLotsPerOrder: bigint;
  maxBuyPriceTicks: bigint;
  minSellPriceTicks: bigint;
  minSlotsBetweenOrders: bigint;
  maxOrdersTotal: bigint;
  minFreeCollateralQuoteLots: bigint;
  minCollateralQuoteLots: bigint;
  maxMaintenanceMarginQuoteLots: bigint;
  maxCollateralDropQuoteLots: bigint;
  maxNetExposureBaseLots: bigint;
  reduceOnly: number;
  allowFlip: number;
}

export interface UpdateMandateArgs {
  agent?: PublicKey;
  paused?: number;
  expiresAtSlot?: bigint;
  maxBaseLotsPerOrder?: bigint;
  maxBuyPriceTicks?: bigint;
  minSellPriceTicks?: bigint;
  minSlotsBetweenOrders?: bigint;
  maxOrdersTotal?: bigint;
  minFreeCollateralQuoteLots?: bigint;
  minCollateralQuoteLots?: bigint;
  maxMaintenanceMarginQuoteLots?: bigint;
  maxCollateralDropQuoteLots?: bigint;
  maxNetExposureBaseLots?: bigint;
  reduceOnly?: number;
  allowFlip?: number;
}

export interface GuardedOrderArgs {
  side: Side;
  numBaseLots: bigint;
  priceInTicks: bigint;
  lastValidSlot?: bigint;
  matchLimit?: bigint;
  minBaseLotsToFill?: bigint;
}

function writePubkey(writer: BorshWriter, value: PublicKey): void {
  writer.bytes(value.toBytes());
}

export function encodeOpenMandateArgs(args: OpenMandateArgs): Uint8Array {
  const writer = new BorshWriter()
    .u8(args.portfolioIndex)
    .u8(args.subaccountIndex);
  writePubkey(writer, args.agent);
  writePubkey(writer, args.orderbook);
  writer
    .u64(args.expiresAtSlot)
    .u64(args.maxBaseLotsPerOrder)
    .u64(args.maxBuyPriceTicks)
    .u64(args.minSellPriceTicks)
    .u64(args.minSlotsBetweenOrders)
    .u64(args.maxOrdersTotal)
    .u64(args.minFreeCollateralQuoteLots)
    .u64(args.minCollateralQuoteLots)
    .u64(args.maxMaintenanceMarginQuoteLots)
    .u64(args.maxCollateralDropQuoteLots)
    .u64(args.maxNetExposureBaseLots)
    .u8(args.reduceOnly)
    .u8(args.allowFlip);
  return writer.toUint8Array();
}

export function encodeUpdateMandateArgs(args: UpdateMandateArgs): Uint8Array {
  const writer = new BorshWriter();
  writer.option(args.agent, writePubkey);
  writer.option(args.paused, (w, value) => w.u8(value));
  writer.option(args.expiresAtSlot, (w, value) => w.u64(value));
  writer.option(args.maxBaseLotsPerOrder, (w, value) => w.u64(value));
  writer.option(args.maxBuyPriceTicks, (w, value) => w.u64(value));
  writer.option(args.minSellPriceTicks, (w, value) => w.u64(value));
  writer.option(args.minSlotsBetweenOrders, (w, value) => w.u64(value));
  writer.option(args.maxOrdersTotal, (w, value) => w.u64(value));
  writer.option(args.minFreeCollateralQuoteLots, (w, value) => w.u64(value));
  writer.option(args.minCollateralQuoteLots, (w, value) => w.u64(value));
  writer.option(args.maxMaintenanceMarginQuoteLots, (w, value) => w.u64(value));
  writer.option(args.maxCollateralDropQuoteLots, (w, value) => w.u64(value));
  writer.option(args.maxNetExposureBaseLots, (w, value) => w.u64(value));
  writer.option(args.reduceOnly, (w, value) => w.u8(value));
  writer.option(args.allowFlip, (w, value) => w.u8(value));
  return writer.toUint8Array();
}

export function encodeGuardedOrderArgs(
  args: GuardedOrderArgs,
  globalTraderIndexCount: number,
  activeTraderBufferCount: number,
): Uint8Array {
  return new BorshWriter()
    .u8(args.side === "bid" ? 0 : 1)
    .u64(args.numBaseLots)
    .u64(args.priceInTicks)
    .u64(args.lastValidSlot ?? 0n)
    .u64(args.matchLimit ?? 0n)
    .u64(args.minBaseLotsToFill ?? 0n)
    .u8(globalTraderIndexCount)
    .u8(activeTraderBufferCount)
    .toUint8Array();
}

function instruction(
  programId: PublicKey,
  tag: Uint8Array,
  args: Uint8Array,
  keys: TransactionInstruction["keys"],
): TransactionInstruction {
  return new TransactionInstruction({
    programId,
    keys,
    data: Buffer.from(concatBytes([tag, args])),
  });
}

export function buildOpenMandateInstruction(params: {
  owner: PublicKey;
  traderAccount: PublicKey;
  orderbook: PublicKey;
  args: OpenMandateArgs;
  addresses?: Partial<TetherlineAddresses>;
}): TransactionInstruction {
  const addresses = mergeAddresses(params.addresses);
  const [mandate] = mandatePda(params.traderAccount, addresses.programId);
  const [guard] = guardPda(params.traderAccount, addresses.programId);
  return instruction(addresses.programId, TAGS.openMandate, encodeOpenMandateArgs(params.args), [
    { pubkey: params.owner, isSigner: true, isWritable: true },
    { pubkey: params.traderAccount, isSigner: false, isWritable: false },
    { pubkey: params.orderbook, isSigner: false, isWritable: false },
    { pubkey: mandate, isSigner: false, isWritable: true },
    { pubkey: guard, isSigner: false, isWritable: true },
    { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
  ]);
}

export function buildUpdateMandateInstruction(params: {
  owner: PublicKey;
  mandate: PublicKey;
  args: UpdateMandateArgs;
  addresses?: Partial<TetherlineAddresses>;
}): TransactionInstruction {
  const addresses = mergeAddresses(params.addresses);
  return instruction(addresses.programId, TAGS.updateMandate, encodeUpdateMandateArgs(params.args), [
    { pubkey: params.owner, isSigner: true, isWritable: false },
    { pubkey: params.mandate, isSigner: false, isWritable: true },
  ]);
}

export function buildGuardedOrderInstruction(params: {
  agent: PublicKey;
  traderAccount: PublicKey;
  orderbook: PublicKey;
  args: GuardedOrderArgs;
  mandate?: PublicKey;
  addresses?: Partial<TetherlineAddresses>;
}): TransactionInstruction {
  const addresses = mergeAddresses(params.addresses);
  const [derivedMandate] = mandatePda(params.traderAccount, addresses.programId);
  const [guard] = guardPda(params.traderAccount, addresses.programId);
  const [spline] = splineCollectionPda(params.orderbook, addresses.phoenixProgramId);
  const mandate = params.mandate ?? derivedMandate;

  const keys: TransactionInstruction["keys"] = [
    { pubkey: params.agent, isSigner: true, isWritable: false },
    { pubkey: mandate, isSigner: false, isWritable: true },
    { pubkey: guard, isSigner: false, isWritable: true },
    { pubkey: params.traderAccount, isSigner: false, isWritable: true },
    { pubkey: addresses.phoenixProgramId, isSigner: false, isWritable: false },
    { pubkey: addresses.phoenixLogAuthority, isSigner: false, isWritable: false },
    { pubkey: addresses.phoenixGlobalConfiguration, isSigner: false, isWritable: true },
    { pubkey: addresses.perpAssetMap, isSigner: false, isWritable: true },
    { pubkey: params.orderbook, isSigner: false, isWritable: true },
    { pubkey: spline, isSigner: false, isWritable: true },
    { pubkey: addresses.hawkeyeProgramId, isSigner: false, isWritable: false },
    ...addresses.globalTraderIndex.map((pubkey) => ({ pubkey, isSigner: false, isWritable: true })),
    ...addresses.activeTraderBuffer.map((pubkey) => ({ pubkey, isSigner: false, isWritable: true })),
  ];
  const data = encodeGuardedOrderArgs(
    params.args,
    addresses.globalTraderIndex.length,
    addresses.activeTraderBuffer.length,
  );
  return instruction(addresses.programId, TAGS.guardedOrder, data, keys);
}

export function buildCloseMandateInstruction(params: {
  owner: PublicKey;
  mandate: PublicKey;
  traderAccount: PublicKey;
  addresses?: Partial<TetherlineAddresses>;
}): TransactionInstruction {
  const addresses = mergeAddresses(params.addresses);
  return instruction(addresses.programId, TAGS.closeMandate, new Uint8Array(), [
    { pubkey: params.owner, isSigner: true, isWritable: true },
    { pubkey: params.mandate, isSigner: false, isWritable: true },
    { pubkey: params.traderAccount, isSigner: false, isWritable: true },
    { pubkey: addresses.phoenixProgramId, isSigner: false, isWritable: false },
    { pubkey: addresses.phoenixLogAuthority, isSigner: false, isWritable: false },
    { pubkey: addresses.phoenixGlobalConfiguration, isSigner: false, isWritable: false },
  ]);
}

/**
 * Phoenix `DelegateTrader` (owner -> another position authority).
 * Exact account order copied from rise-public/rust/ix/src/delegate_trader.rs.
 */
export function buildDelegateTraderInstruction(params: {
  owner: PublicKey;
  traderAccount: PublicKey;
  newAuthority: PublicKey;
  addresses?: Partial<TetherlineAddresses>;
}): TransactionInstruction {
  const addresses = mergeAddresses(params.addresses);
  return instruction(
    addresses.phoenixProgramId,
    DELEGATE_TRADER_DISC,
    new Uint8Array(),
    [
      { pubkey: addresses.phoenixProgramId, isSigner: false, isWritable: false },
      { pubkey: addresses.phoenixLogAuthority, isSigner: false, isWritable: false },
      { pubkey: addresses.phoenixGlobalConfiguration, isSigner: false, isWritable: false },
      { pubkey: params.owner, isSigner: true, isWritable: false },
      { pubkey: params.traderAccount, isSigner: false, isWritable: true },
      { pubkey: params.newAuthority, isSigner: false, isWritable: false },
    ],
  );
}

/** Delegate the trader account's position authority to the TETHERLINE guard PDA. */
export function buildDelegateToGuardInstruction(params: {
  owner: PublicKey;
  traderAccount: PublicKey;
  addresses?: Partial<TetherlineAddresses>;
}): TransactionInstruction {
  const addresses = mergeAddresses(params.addresses);
  const [guard] = guardPda(params.traderAccount, addresses.programId);
  return buildDelegateTraderInstruction({
    owner: params.owner,
    traderAccount: params.traderAccount,
    newAuthority: guard,
    addresses,
  });
}

