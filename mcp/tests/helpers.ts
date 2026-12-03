import { PublicKey } from "@solana/web3.js";
import type {
  LimitsResult,
  MarginResult,
  PositionResult,
  SimulationResult,
} from "@tetherline/sdk";
import { vi } from "vitest";

import { AuditLogger } from "../src/audit.js";
import type { ToolClient, ToolContext } from "../src/tools/types.js";

const fill = (byte: number) => new PublicKey(new Uint8Array(32).fill(byte));
const now = new Date().toISOString();

export function makeFakeContext(tradingEnabled = false) {
  const trader = fill(1);
  const mandate = fill(2);
  const values = {
    trader,
    mandate,
    limits: {
      mandateAddress: mandate,
      traderAccount: trader,
      mandate: { assetId: 7 },
      currentSlot: 200,
      expired: false,
      paused: false,
      remainingOrders: 5n,
      provenance: { source: "test", fetchedAt: now },
    } as unknown as LimitsResult,
    margin: {
      margin: { kind: "view_margin", collateralQuoteLots: 100n },
      logs: [],
      provenance: { source: "test", fetchedAt: now },
    } as unknown as MarginResult,
    position: {
      position: { kind: "view_margin_for_asset", baseLots: 2n },
      logs: [],
      provenance: { source: "test", fetchedAt: now },
    } as unknown as PositionResult,
    simulation: {
      ok: true,
      accepted: true,
      logs: [],
      pre: { collateral: 100n, freeCollateral: 90n, maintenance: 10n },
      post: { collateral: 99n, freeCollateral: 89n, maintenance: 11n, liquidatable: false },
      provenance: { source: "test", fetchedAt: now },
    } satisfies SimulationResult,
  };

  const client = {
    getLimits: vi.fn(async () => values.limits),
    readMargin: vi.fn(async () => values.margin),
    readPosition: vi.fn(async () => values.position),
    simulateOrder: vi.fn(async () => values.simulation),
    placeOrder: vi.fn(async () => ({ ...values.simulation, sent: true })),
  };

  const ctx: ToolContext = {
    client: client as unknown as ToolClient,
    audit: new AuditLogger({ path: "unused-audit.jsonl", enabled: false }),
    tradingEnabled,
    defaultTraderAccount: trader,
  };
  return { ctx, client, values };
}
