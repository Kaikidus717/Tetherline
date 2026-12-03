import { randomUUID } from "node:crypto";

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { toJsonSafe } from "@tetherline/sdk";
import { z } from "zod";

import {
  errorMessage,
  runGetLimits,
  runGetMargin,
  runGetPosition,
  runPlaceOrder,
  runSimulateOrder,
  type GetLimitsInput,
  type GetPositionInput,
  type OrderInput,
  type PlaceOrderInput,
  type RefInput,
} from "./handlers.js";
import type { ToolContext } from "./types.js";

const u64 = z.union([z.string(), z.number()]);
const account = z.string().optional();

function textResult(payload: Record<string, unknown>, isError = false): CallToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify(payload) }],
    ...(isError ? { isError: true } : {}),
  };
}

async function runTool(
  name: string,
  ctx: ToolContext,
  args: unknown,
  callback: () => Promise<Record<string, unknown>>,
): Promise<CallToolResult> {
  const requestId = randomUUID();
  try {
    const result = await callback();
    const payload = { requestId, ...(toJsonSafe(result) as Record<string, unknown>) };
    await ctx.audit.log(name, args, payload);
    return textResult(payload);
  } catch (error) {
    const payload = { requestId, ok: false, error: errorMessage(error) };
    await ctx.audit.log(name, args, payload);
    return textResult(payload, true);
  }
}

export function registerTetherlineTools(server: McpServer, ctx: ToolContext): void {
  server.registerTool(
    "get_limits",
    {
      title: "Get TETHERLINE mandate limits",
      description:
        "Read the on-chain TETHERLINE mandate for a trader or mandate PDA. Returns the raw size cap, price corridor (ticks), cooldown, session cap, collateral/margin limits, position guardrails, pause/expiry state, and optionally the current Hawkeye margin. Call this before sizing any order.",
      inputSchema: {
        traderAccount: account,
        mandate: account,
        includeMargin: z.boolean().optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) =>
      runTool("get_limits", ctx, args, () =>
        runGetLimits(args as GetLimitsInput, ctx),
      ),
  );

  server.registerTool(
    "get_margin",
    {
      title: "Get Hawkeye margin",
      description:
        "Read the current Phoenix/Hawkeye margin snapshot for the mandate's trader account: collateral, free collateral, maintenance margin, liquidation state, unrealized PnL, and risk tier.",
      inputSchema: { traderAccount: account, mandate: account },
      annotations: { readOnlyHint: true },
    },
    async (args) =>
      runTool("get_margin", ctx, args, () => runGetMargin(args as RefInput, ctx)),
  );

  server.registerTool(
    "get_position",
    {
      title: "Get guarded market position",
      description:
        "Read the current per-asset Phoenix position via Hawkeye ViewMarginForAsset: base lots (signed), entry price, mark price, position value, unrealized PnL, and margin requirements. Defaults to the mandate's market.",
      inputSchema: {
        traderAccount: account,
        mandate: account,
        assetId: z.number().int().nonnegative().optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) =>
      runTool("get_position", ctx, args, () =>
        runGetPosition(args as GetPositionInput, ctx),
      ),
  );

  server.registerTool(
    "simulate_order",
    {
      title: "Simulate a guarded order",
      description:
        "Simulate TETHERLINE guarded_order against Phoenix and Hawkeye via RPC. No order is sent. Returns accepted/refused, PRE/POST margin when accepted, and for refusals the TETHERLINE_* rule, exact actual/limit numbers, a plain-language suggestion, and PRE margin context. Use numBaseLots and priceInTicks (raw venue units).",
      inputSchema: {
        traderAccount: account,
        mandate: account,
        side: z.enum(["bid", "ask"]),
        numBaseLots: u64,
        priceInTicks: u64,
        lastValidSlot: u64.optional(),
        matchLimit: u64.optional(),
        minBaseLotsToFill: u64.optional(),
        includePreMargin: z.boolean().optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) =>
      runTool("simulate_order", ctx, args, () =>
        runSimulateOrder(args as OrderInput, ctx),
      ),
  );

  server.registerTool(
    "place_order",
    {
      title: "Place a real guarded order",
      description:
        "Send a real TETHERLINE guarded_order signed by the configured agent key. It simulates first by default and refuses to send a rejected order unless sendRefusedDemo is true. Requires TETHERLINE_ENABLE_TRADING=1. Real funds are at risk inside the mandate limits.",
      inputSchema: {
        traderAccount: account,
        mandate: account,
        side: z.enum(["bid", "ask"]),
        numBaseLots: u64,
        priceInTicks: u64,
        lastValidSlot: u64.optional(),
        matchLimit: u64.optional(),
        minBaseLotsToFill: u64.optional(),
        skipPreflight: z.boolean().optional(),
        simulateFirst: z.boolean().optional(),
        sendRefusedDemo: z.boolean().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async (args) =>
      runTool("place_order", ctx, args, () =>
        runPlaceOrder(args as PlaceOrderInput, ctx),
      ),
  );
}
