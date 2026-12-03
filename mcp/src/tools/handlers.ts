import { PublicKey } from "@solana/web3.js";
import type {
  MarginResult,
  OrderRequest,
  PlaceOrderRequest,
} from "@tetherline/sdk";

import type { ToolContext } from "./types.js";

export interface RefInput {
  traderAccount?: string;
  mandate?: string;
}

export interface GetLimitsInput extends RefInput {
  includeMargin?: boolean;
}

export interface OrderInput extends RefInput {
  side: "bid" | "ask";
  numBaseLots: string | number;
  priceInTicks: string | number;
  lastValidSlot?: string | number;
  matchLimit?: string | number;
  minBaseLotsToFill?: string | number;
  includePreMargin?: boolean;
}

export interface PlaceOrderInput extends OrderInput {
  skipPreflight?: boolean;
  simulateFirst?: boolean;
  sendRefusedDemo?: boolean;
}

export interface GetPositionInput extends RefInput {
  assetId?: number;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function bigintValue(value: string | number | undefined, fallback = 0n): bigint {
  if (value === undefined) return fallback;
  if (typeof value === "number") {
    if (!Number.isInteger(value) || value < 0) {
      throw new Error(`expected a non-negative integer, got ${value}`);
    }
    return BigInt(value);
  }
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`expected an unsigned integer string, got ${value}`);
  }
  return BigInt(trimmed);
}

function resolveRef(input: RefInput, ctx: ToolContext): {
  traderAccount?: PublicKey;
  mandate?: PublicKey;
} {
  const traderAccount = input.traderAccount
    ? new PublicKey(input.traderAccount)
    : ctx.defaultTraderAccount;
  const mandate = input.mandate ? new PublicKey(input.mandate) : undefined;
  if (!traderAccount && !mandate) {
    throw new Error(
      "traderAccount or mandate is required (or set TETHERLINE_TRADER_ACCOUNT)",
    );
  }
  return { traderAccount, mandate };
}

function orderRequest(input: OrderInput, ctx: ToolContext): OrderRequest {
  return {
    ...resolveRef(input, ctx),
    side: input.side,
    numBaseLots: bigintValue(input.numBaseLots),
    priceInTicks: bigintValue(input.priceInTicks),
    lastValidSlot:
      input.lastValidSlot === undefined ? undefined : bigintValue(input.lastValidSlot),
    matchLimit:
      input.matchLimit === undefined ? undefined : bigintValue(input.matchLimit),
    minBaseLotsToFill:
      input.minBaseLotsToFill === undefined
        ? undefined
        : bigintValue(input.minBaseLotsToFill),
    includePreMargin: input.includePreMargin,
  };
}

export async function runGetLimits(input: GetLimitsInput, ctx: ToolContext) {
  const limits = await ctx.client.getLimits(resolveRef(input, ctx));
  let margin: MarginResult | undefined;
  let marginError: string | undefined;
  if (input.includeMargin ?? true) {
    try {
      margin = await ctx.client.readMargin({ mandate: limits.mandateAddress });
    } catch (error) {
      marginError = errorMessage(error);
    }
  }
  return { ok: true, limits, margin, marginError };
}

export async function runSimulateOrder(input: OrderInput, ctx: ToolContext) {
  const simulation = await ctx.client.simulateOrder(orderRequest(input, ctx));
  return { ok: simulation.accepted, simulation };
}

export async function runPlaceOrder(input: PlaceOrderInput, ctx: ToolContext) {
  if (!ctx.tradingEnabled) {
    return {
      ok: false,
      error:
        "Trading is disabled. Set TETHERLINE_ENABLE_TRADING=1 to allow real orders.",
    };
  }
  const request: PlaceOrderRequest = {
    ...orderRequest(input, ctx),
    skipPreflight: input.skipPreflight ?? false,
    simulateFirst: input.simulateFirst ?? true,
    sendRefusedDemo: input.sendRefusedDemo ?? false,
  };
  const result = await ctx.client.placeOrder(request);
  return { ok: result.accepted, result };
}

export async function runGetMargin(input: RefInput, ctx: ToolContext) {
  const margin = await ctx.client.readMargin(resolveRef(input, ctx));
  return { ok: true, margin };
}

export async function runGetPosition(input: GetPositionInput, ctx: ToolContext) {
  const position = await ctx.client.readPosition(
    resolveRef(input, ctx),
    input.assetId,
  );
  return { ok: true, position };
}

export { errorMessage };
