import type { PublicKey } from "@solana/web3.js";
import type { TetherlineClient } from "@tetherline/sdk";

import type { AuditLogger } from "../audit.js";

export type ToolClient = Pick<
  TetherlineClient,
  "getLimits" | "simulateOrder" | "placeOrder" | "readMargin" | "readPosition"
>;

export interface ToolContext {
  client: ToolClient;
  audit: AuditLogger;
  tradingEnabled: boolean;
  defaultTraderAccount?: PublicKey;
}
