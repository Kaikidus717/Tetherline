import { describe, expect, it } from "vitest";

import {
  runGetLimits,
  runGetMargin,
  runGetPosition,
  runPlaceOrder,
  runSimulateOrder,
} from "../src/tools/handlers.js";
import { makeFakeContext } from "./helpers.js";

describe("MCP tool handlers", () => {
  it("get_limits includes limits and current margin by default", async () => {
    const { ctx, client } = makeFakeContext();
    const result = await runGetLimits({}, ctx);
    expect(result.ok).toBe(true);
    expect(result.limits).toBeDefined();
    expect(result.margin).toBeDefined();
    expect(client.readMargin).toHaveBeenCalledOnce();
  });

  it("get_limits can skip the margin read", async () => {
    const { ctx, client } = makeFakeContext();
    const result = await runGetLimits({ includeMargin: false }, ctx);
    expect(result.ok).toBe(true);
    expect(result.margin).toBeUndefined();
    expect(client.readMargin).not.toHaveBeenCalled();
  });

  it("simulate_order converts u64 strings and returns accepted", async () => {
    const { ctx, client } = makeFakeContext();
    const result = await runSimulateOrder(
      { side: "ask", numBaseLots: "7", priceInTicks: "123456789" },
      ctx,
    );
    expect(result.ok).toBe(true);
    expect(client.simulateOrder).toHaveBeenCalledWith(
      expect.objectContaining({ side: "ask", numBaseLots: 7n, priceInTicks: 123_456_789n }),
    );
  });

  it("place_order refuses when trading is disabled", async () => {
    const { ctx, client } = makeFakeContext(false);
    const result = await runPlaceOrder(
      { side: "bid", numBaseLots: 1, priceInTicks: 100 },
      ctx,
    );
    expect(result.ok).toBe(false);
    expect(result.error).toContain("TETHERLINE_ENABLE_TRADING");
    expect(client.placeOrder).not.toHaveBeenCalled();
  });

  it("place_order forwards when trading is enabled", async () => {
    const { ctx, client } = makeFakeContext(true);
    const result = await runPlaceOrder(
      { side: "bid", numBaseLots: "3", priceInTicks: "101" },
      ctx,
    );
    expect(result.ok).toBe(true);
    expect(client.placeOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        side: "bid",
        numBaseLots: 3n,
        priceInTicks: 101n,
        simulateFirst: true,
        skipPreflight: false,
      }),
    );
  });

  it("get_margin and get_position use the default trader", async () => {
    const { ctx, client } = makeFakeContext();
    expect((await runGetMargin({}, ctx)).ok).toBe(true);
    expect((await runGetPosition({ assetId: 9 }, ctx)).ok).toBe(true);
    expect(client.readPosition).toHaveBeenCalledWith(
      expect.objectContaining({ traderAccount: ctx.defaultTraderAccount }),
      9,
    );
  });

  it("rejects malformed u64 inputs", async () => {
    const { ctx } = makeFakeContext();
    await expect(
      runSimulateOrder({ side: "bid", numBaseLots: "-1", priceInTicks: "1" }, ctx),
    ).rejects.toThrow(/unsigned integer/);
  });
});
