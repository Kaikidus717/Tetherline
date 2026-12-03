import fs from "node:fs";

import { Keypair, PublicKey, type Finality } from "@solana/web3.js";
import {
  DEFAULT_ADDRESSES,
  mergeAddresses,
  type TetherlineAddresses,
} from "@tetherline/sdk";

export type McpTransportKind = "stdio" | "http";

export interface McpConfig {
  rpcUrl: string;
  commitment: Finality;
  cluster: "mainnet-beta" | "devnet";
  addresses: TetherlineAddresses;
  agentKeypair?: Keypair;
  defaultTraderAccount?: PublicKey;
  tradingEnabled: boolean;
  auditPath: string;
  auditEnabled: boolean;
  transport: McpTransportKind;
  host: string;
  port: number;
  path: string;
}

function parseBool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  return ["1", "true", "yes", "on"].includes(value.trim().toLowerCase());
}

function parseKey(value: string | undefined, fallback: PublicKey): PublicKey {
  return value ? new PublicKey(value.trim()) : fallback;
}

function parseKeyList(
  value: string | undefined,
  fallback: readonly PublicKey[],
): PublicKey[] {
  if (!value) return [...fallback];
  return value
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => new PublicKey(entry));
}

function parseCommitment(value: string | undefined): Finality {
  return value?.trim().toLowerCase() === "finalized" ? "finalized" : "confirmed";
}

function parseCluster(value: string | undefined): "mainnet-beta" | "devnet" {
  return value?.trim().toLowerCase() === "devnet" ? "devnet" : "mainnet-beta";
}

function loadKeypair(path: string | undefined): Keypair | undefined {
  if (!path) return undefined;
  const raw = fs.readFileSync(path, "utf8");
  const secret = JSON.parse(raw) as number[];
  if (!Array.isArray(secret)) throw new Error(`invalid keypair file: ${path}`);
  return Keypair.fromSecretKey(Uint8Array.from(secret));
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): McpConfig {
  const overrides = {
    programId: parseKey(env.TETHERLINE_PROGRAM_ID, DEFAULT_ADDRESSES.programId),
    phoenixProgramId: parseKey(
      env.TETHERLINE_PHOENIX_PROGRAM_ID,
      DEFAULT_ADDRESSES.phoenixProgramId,
    ),
    phoenixLogAuthority: parseKey(
      env.TETHERLINE_PHOENIX_LOG_AUTHORITY,
      DEFAULT_ADDRESSES.phoenixLogAuthority,
    ),
    phoenixGlobalConfiguration: parseKey(
      env.TETHERLINE_PHOENIX_GLOBAL_CONFIG,
      DEFAULT_ADDRESSES.phoenixGlobalConfiguration,
    ),
    hawkeyeProgramId: parseKey(
      env.TETHERLINE_HAWKEYE_PROGRAM_ID,
      DEFAULT_ADDRESSES.hawkeyeProgramId,
    ),
    perpAssetMap: parseKey(env.TETHERLINE_PERP_ASSET_MAP, DEFAULT_ADDRESSES.perpAssetMap),
    globalTraderIndex: parseKeyList(
      env.TETHERLINE_GLOBAL_TRADER_INDEX,
      DEFAULT_ADDRESSES.globalTraderIndex,
    ),
    activeTraderBuffer: parseKeyList(
      env.TETHERLINE_ACTIVE_TRADER_BUFFER,
      DEFAULT_ADDRESSES.activeTraderBuffer,
    ),
  };

  const defaultTraderAccount = env.TETHERLINE_TRADER_ACCOUNT
    ? new PublicKey(env.TETHERLINE_TRADER_ACCOUNT.trim())
    : undefined;

  return {
    rpcUrl: env.TETHERLINE_RPC_URL?.trim() || "https://api.mainnet-beta.solana.com",
    commitment: parseCommitment(env.TETHERLINE_COMMITMENT),
    cluster: parseCluster(env.TETHERLINE_CLUSTER),
    addresses: mergeAddresses(overrides),
    agentKeypair: loadKeypair(env.TETHERLINE_AGENT_KEYPAIR_PATH),
    defaultTraderAccount,
    tradingEnabled: parseBool(env.TETHERLINE_ENABLE_TRADING, false),
    auditPath: env.TETHERLINE_AUDIT_LOG?.trim() || ".tetherline-audit.jsonl",
    auditEnabled: !parseBool(env.TETHERLINE_AUDIT_DISABLE, false),
    transport:
      env.TETHERLINE_MCP_TRANSPORT?.trim().toLowerCase() === "http" ? "http" : "stdio",
    host: env.MCP_HOST?.trim() || "127.0.0.1",
    port: Number.parseInt(env.MCP_PORT ?? env.PORT ?? "3001", 10),
    path: env.MCP_PATH?.trim() || "/api/mcp",
  };
}

export function describeConfig(config: McpConfig): string {
  return [
    `rpc=${config.rpcUrl}`,
    `cluster=${config.cluster}`,
    `transport=${config.transport}`,
    `trading=${config.tradingEnabled ? "ENABLED" : "disabled (simulation/read-only)"}`,
    `agent=${config.agentKeypair?.publicKey.toBase58() ?? "none"}`,
    `trader=${config.defaultTraderAccount?.toBase58() ?? "unset"}`,
  ].join(" ");
}
