import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";

import { createTetherlineServer } from "../src/server.js";
import { makeFakeContext } from "./helpers.js";

function parseToolResult(result: {
  content: Array<{ type: string; text?: string }>;
}): Record<string, unknown> {
  const text = result.content[0]?.text;
  if (!text) throw new Error("tool returned no text content");
  return JSON.parse(text) as Record<string, unknown>;
}

describe("MCP registration", () => {
  it("lists the TETHERLINE tools and serves get_limits", async () => {
    const { ctx } = makeFakeContext(false);
    const server = createTetherlineServer(ctx);
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "tetherline-test", version: "0.0.0" });
    await Promise.all([
      client.connect(clientTransport),
      server.connect(serverTransport),
    ]);

    try {
      const { tools } = await client.listTools();
      const names = tools.map((tool) => tool.name).sort();
      expect(names).toEqual([
        "get_limits",
        "get_margin",
        "get_position",
        "place_order",
        "simulate_order",
      ]);

      const limits = parseToolResult(
        (await client.callTool({ name: "get_limits", arguments: {} })) as {
          content: Array<{ type: string; text?: string }>;
        },
      );
      expect(limits.ok).toBe(true);
      expect(limits.requestId).toBeTypeOf("string");

      const refused = parseToolResult(
        (await client.callTool({
          name: "place_order",
          arguments: { side: "bid", numBaseLots: "1", priceInTicks: "100" },
        })) as { content: Array<{ type: string; text?: string }> },
      );
      expect(refused.ok).toBe(false);
      expect(String(refused.error)).toContain("TETHERLINE_ENABLE_TRADING");
    } finally {
      await client.close();
      await server.close();
    }
  });
});
