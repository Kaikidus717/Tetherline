import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import { registerTetherlineTools } from "./tools/register.js";
import type { ToolContext } from "./tools/types.js";

export function createTetherlineServer(ctx: ToolContext): McpServer {
  const server = new McpServer(
    { name: "tetherline", version: "0.1.0" },
    {
      instructions:
        "TETHERLINE is an on-chain risk leash for Phoenix perpetuals. " +
        "Call get_limits before sizing an order, use simulate_order to preview the exact " +
        "margin/rule outcome, and only then call place_order. Refusals include the " +
        "TETHERLINE_* rule with actual/limit numbers and a suggested next step. " +
        "place_order is a real transaction and is disabled unless the operator sets " +
        "TETHERLINE_ENABLE_TRADING=1. Never claim orders cannot lose money.",
    },
  );
  registerTetherlineTools(server, ctx);
  return server;
}
