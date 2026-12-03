#!/usr/bin/env node
import { randomUUID } from "node:crypto";

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import { TetherlineClient } from "@tetherline/sdk";
import { Connection } from "@solana/web3.js";
import express, { type Request, type Response } from "express";

import { AuditLogger } from "./audit.js";
import { describeConfig, loadConfig, type McpConfig } from "./config.js";
import { createTetherlineServer } from "./server.js";
import type { ToolContext } from "./tools/types.js";

function createContext(config: McpConfig): ToolContext {
  const connection = new Connection(config.rpcUrl, config.commitment);
  const client = new TetherlineClient({
    connection,
    addresses: config.addresses,
    agentKeypair: config.agentKeypair,
    feePayer: config.agentKeypair?.publicKey,
    commitment: config.commitment,
    cluster: config.cluster,
  });
  return {
    client,
    audit: new AuditLogger({ path: config.auditPath, enabled: config.auditEnabled }),
    tradingEnabled: config.tradingEnabled,
    defaultTraderAccount: config.defaultTraderAccount,
  };
}

async function runStdio(ctx: ToolContext): Promise<void> {
  const server = createTetherlineServer(ctx);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("[tetherline-mcp] stdio ready");
}

function sessionIdFrom(req: Request): string | undefined {
  const value = req.headers["mcp-session-id"];
  return typeof value === "string" ? value : undefined;
}

function sendJsonRpcError(res: Response, status: number, message: string): void {
  if (res.headersSent) return;
  res.status(status).json({
    jsonrpc: "2.0",
    error: { code: -32_000, message },
    id: null,
  });
}

async function runHttp(ctx: ToolContext, config: McpConfig): Promise<void> {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  interface Session {
    transport: StreamableHTTPServerTransport;
    server: McpServer;
  }
  const sessions = new Map<string, Session>();

  app.get("/health", (_req, res) => {
    res.json({ ok: true, service: "tetherline-mcp" });
  });

  app.post(config.path, async (req, res) => {
    try {
      const sessionId = sessionIdFrom(req);
      if (sessionId) {
        const session = sessions.get(sessionId);
        if (!session) {
          sendJsonRpcError(res, 404, "Session not found");
          return;
        }
        await session.transport.handleRequest(req, res, req.body);
        return;
      }
      if (!isInitializeRequest(req.body)) {
        sendJsonRpcError(res, 400, "Bad Request: initialize request required");
        return;
      }

      const server = createTetherlineServer(ctx);
      let transport!: StreamableHTTPServerTransport;
      transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => randomUUID(),
        onsessioninitialized: (id) => {
          sessions.set(id, { transport, server });
        },
      });
      transport.onclose = () => {
        const id = transport.sessionId;
        if (id) sessions.delete(id);
      };
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (error) {
      console.error("[tetherline-mcp] http error:", error);
      sendJsonRpcError(res, 500, "Internal server error");
    }
  });

  const handleSession = async (req: Request, res: Response) => {
    const sessionId = sessionIdFrom(req);
    if (!sessionId) {
      sendJsonRpcError(res, 400, "Bad Request: missing session id");
      return;
    }
    const session = sessions.get(sessionId);
    if (!session) {
      sendJsonRpcError(res, 404, "Session not found");
      return;
    }
    await session.transport.handleRequest(req, res, req.body);
  };
  app.get(config.path, handleSession);
  app.delete(config.path, handleSession);

  await new Promise<void>((resolve) => {
    app.listen(config.port, config.host, () => {
      console.error(
        `[tetherline-mcp] Streamable HTTP at http://${config.host}:${config.port}${config.path}`,
      );
      resolve();
    });
  });
}

async function main(): Promise<void> {
  const config = loadConfig();
  console.error(`[tetherline-mcp] ${describeConfig(config)}`);
  if (!config.agentKeypair) {
    console.error(
      "[tetherline-mcp] no TETHERLINE_AGENT_KEYPAIR_PATH; get_limits works, but margin/simulate/place tools need a funded fee payer",
    );
  }
  if (config.rpcUrl.includes("api.mainnet-beta.solana.com")) {
    console.error(
      "[tetherline-mcp] using the public mainnet RPC; set TETHERLINE_RPC_URL to a dedicated RPC for reliable simulations",
    );
  }
  const ctx = createContext(config);
  if (config.transport === "http") {
    await runHttp(ctx, config);
  } else {
    await runStdio(ctx);
  }
}

main().catch((error) => {
  console.error("[tetherline-mcp] fatal:", error);
  process.exit(1);
});
