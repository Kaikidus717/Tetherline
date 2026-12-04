#!/usr/bin/env node
import { randomUUID } from "node:crypto";

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import express, { type Request, type Response } from "express";

import { SandboxClient } from "./client.js";
import { describeSandboxConfig, loadSandboxConfig, type SandboxMcpConfig } from "./config.js";
import { registerSandboxTools, type SandboxState } from "./tools.js";

function createServer(client: SandboxClient, config: SandboxMcpConfig, state: SandboxState) {
  const server = new McpServer({ name: "tetherline-sandbox", version: "0.1.0" });
  registerSandboxTools(server, client, config, state);
  return server;
}

async function runStdio(client: SandboxClient, config: SandboxMcpConfig): Promise<void> {
  const state: SandboxState = {
    sessionId: config.initialSessionId,
    preset: config.defaultPreset,
  };
  const server = createServer(client, config, state);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("[tetherline-mcp-sandbox] stdio ready");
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

async function runHttp(client: SandboxClient, config: SandboxMcpConfig): Promise<void> {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  interface Session {
    transport: StreamableHTTPServerTransport;
    server: McpServer;
  }
  const sessions = new Map<string, Session>();

  app.get("/health", (_req, res) => {
    res.json({ ok: true, service: "tetherline-mcp-sandbox", sandbox: config.baseUrl });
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

      const state: SandboxState = {
        sessionId: config.initialSessionId,
        preset: config.defaultPreset,
      };
      const server = createServer(client, config, state);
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
      console.error("[tetherline-mcp-sandbox] http error:", error);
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
        `[tetherline-mcp-sandbox] Streamable HTTP at http://${config.host}:${config.port}${config.path}`,
      );
      resolve();
    });
  });
}

async function main(): Promise<void> {
  const config = loadSandboxConfig();
  console.error(`[tetherline-mcp-sandbox] ${describeSandboxConfig(config)}`);
  const client = new SandboxClient(config.baseUrl, config.timeoutMs);
  if (config.transport === "http") {
    await runHttp(client, config);
  } else {
    await runStdio(client, config);
  }
}

main().catch((error) => {
  console.error("[tetherline-mcp-sandbox] fatal:", error);
  process.exit(1);
});
