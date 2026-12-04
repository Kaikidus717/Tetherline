import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";

import { SandboxClient, SandboxHttpError } from "./client.js";
import type { SandboxMcpConfig, SandboxPreset } from "./config.js";

export interface SandboxState {
  sessionId?: string;
  /** Preset is only known for sessions this adapter created; attach sets unknown. */
  preset: SandboxPreset | null;
}

class ToolError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

const sessionIdArg = z
  .string()
  .optional()
  .describe(
    "Sandbox session id. Defaults to the active session (created via create_session or attach_session, or TETHERLINE_SESSION_ID).",
  );

const orderArgs = {
  sessionId: sessionIdArg,
  side: z.enum(["bid", "ask"]).describe("bid = buy, ask = sell."),
  numBaseLots: z
    .number()
    .int()
    .min(1)
    .max(1_000_000)
    .describe("Order size in whole base lots. The mandate caps this per order (25 in the default fixture)."),
  priceInTicks: z
    .union([z.string().regex(/^\d+$/), z.number().int().positive()])
    .describe("Limit price in integer ticks. The mandate enforces buy <= maxBuyPriceTicks and sell >= minSellPriceTicks."),
  matchLimit: z.number().int().min(1).max(100_000).optional().describe("Phoenix match limit. Default 10."),
  minBaseLotsToFill: z
    .number()
    .int()
    .min(0)
    .max(1_000_000)
    .optional()
    .describe("Minimum base lots to fill. Default 1."),
  lastValidSlot: z
    .number()
    .int()
    .min(0)
    .optional()
    .describe("Last valid slot for the order. 0 disables. Default 0."),
};

function textResult(payload: Record<string, unknown>, isError = false): CallToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
    ...(isError ? { isError: true } : {}),
  };
}

function errorPayload(error: unknown): Record<string, unknown> {
  if (error instanceof SandboxHttpError) {
    const info: Record<string, unknown> = {
      code: error.code,
      status: error.status,
      message: error.message,
    };
    if (error.retryable) info.retryable = true;
    if (error.retryAfterMs !== undefined) info.retryAfterMs = error.retryAfterMs;
    if (error.outcomeUnknown) info.outcomeUnknown = true;
    return { ok: false, error: info };
  }
  if (error instanceof ToolError) {
    return { ok: false, error: { code: error.code, message: error.message } };
  }
  return {
    ok: false,
    error: {
      code: "tool_error",
      message: error instanceof Error ? error.message : String(error),
    },
  };
}

function resolveSession(state: SandboxState, override?: string): string {
  const id = override ?? state.sessionId;
  if (!id) {
    throw new ToolError(
      "no_session",
      "No active sandbox session. Call create_session (or attach_session with a session id shown in the terminal) first.",
    );
  }
  return id;
}

async function run(
  tool: string,
  state: SandboxState,
  callback: () => Promise<Record<string, unknown>>,
): Promise<CallToolResult> {
  try {
    const payload = await callback();
    const isError = payload.ok === false;
    return textResult({ tool, activeSessionId: state.sessionId ?? null, ...payload }, isError);
  } catch (error) {
    return textResult({ tool, activeSessionId: state.sessionId ?? null, ...errorPayload(error) }, true);
  }
}

/**
 * Registers every sandbox-backed tool. The adapter mirrors the sandbox HTTP
 * surface one-to-one plus session conveniences, so an external MCP agent can
 * drive the full TETHERLINE lifecycle without any Solana keypair.
 */
export function registerSandboxTools(
  server: McpServer,
  client: SandboxClient,
  config: SandboxMcpConfig,
  state: SandboxState,
): void {
  server.registerTool(
    "sandbox_health",
    {
      title: "Sandbox health and artifacts",
      description:
        "Read the local LiteSVM sandbox health: service version, artifact SHA-256 integrity (Phoenix Eternal, Ember, Hawkeye, TETHERLINE), fixture provenance, and session capacity. No session required.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    () =>
      run("sandbox_health", state, async () => {
        const health = await client.request<Record<string, unknown>>("GET", "/health");
        return { ok: true, health };
      }),
  );

  server.registerTool(
    "create_session",
    {
      title: "Create a sandbox session",
      description:
        "Open one local LiteSVM VM with the real Phoenix/Hawkeye/TETHERLINE artifacts and a fresh mandate. preset=default commits valid orders; preset=risk_breach sets the maintenance cap to 1 so every fill fails post-trade and rolls back. The new session becomes the active session.",
      inputSchema: {
        preset: z
          .enum(["default", "risk_breach"])
          .optional()
          .describe("Scenario preset. Defaults to the adapter's TETHERLINE_PRESET (default)."),
      },
      annotations: { destructiveHint: false, idempotentHint: false },
    },
    ({ preset }) =>
      run("create_session", state, async () => {
        const chosen = preset ?? config.defaultPreset;
        const response = await client.request<{
          session: { sessionId: string };
          [key: string]: unknown;
        }>("POST", "/session", { body: { preset: chosen } });
        state.sessionId = response.session.sessionId;
        state.preset = chosen;
        return { ok: true, preset: chosen, sessionId: response.session.sessionId, ...response };
      }),
  );

  server.registerTool(
    "attach_session",
    {
      title: "Attach to an existing session",
      description:
        "Attach the adapter to a sandbox session created elsewhere, e.g. one started in the TETHERLINE terminal. Copy the session id from the terminal's status menu. The session becomes the active session after a successful /limits read. The preset is not exposed by the sandbox API, so it is recorded as unknown unless supplied here.",
      inputSchema: {
        sessionId: z.string().min(1).describe("Session id to attach to."),
        preset: z
          .enum(["default", "risk_breach"])
          .optional()
          .describe("Optional preset label for display; the sandbox API does not return it."),
      },
      annotations: { readOnlyHint: false },
    },
    ({ sessionId, preset }) =>
      run("attach_session", state, async () => {
        const limits = await client.request<Record<string, unknown>>("GET", "/limits", {
          sessionId,
        });
        state.sessionId = sessionId;
        state.preset = preset ?? null;
        return { ok: true, sessionId, preset: state.preset, limits };
      }),
  );

  server.registerTool(
    "current_session",
    {
      title: "Describe the active session",
      description:
        "Return the active session id and its current mandate snapshot. Use it to confirm the adapter is attached before trading.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    () =>
      run("current_session", state, async () => {
        if (!state.sessionId) {
          return {
            ok: true,
            sessionId: null,
            preset: state.preset,
            message: "No active session. Call create_session or attach_session.",
          };
        }
        const limits = await client.request<Record<string, unknown>>("GET", "/limits", {
          sessionId: state.sessionId,
        });
        return { ok: true, sessionId: state.sessionId, preset: state.preset, limits };
      }),
  );

  server.registerTool(
    "get_limits",
    {
      title: "Read mandate limits",
      description:
        "Read the active mandate: per-order size cap, price corridor, order allowance, cooldown, exposure ceiling, margin ceilings, floors, reduce-only and anti-flip flags, expiry, plus current slot and remaining orders. Always read this before sizing an order.",
      inputSchema: { sessionId: sessionIdArg },
      annotations: { readOnlyHint: true },
    },
    ({ sessionId }) =>
      run("get_limits", state, async () => {
        const id = resolveSession(state, sessionId);
        const limits = await client.request<Record<string, unknown>>("GET", "/limits", {
          sessionId: id,
        });
        return { ok: true, sessionId: id, limits };
      }),
  );

  server.registerTool(
    "get_margin",
    {
      title: "Read margin and collateral",
      description:
        "Read the current Hawkeye margin reading: collateral, free collateral, initial and maintenance margin, unrealized PnL, and liquidation state.",
      inputSchema: { sessionId: sessionIdArg },
      annotations: { readOnlyHint: true },
    },
    ({ sessionId }) =>
      run("get_margin", state, async () => {
        const id = resolveSession(state, sessionId);
        const margin = await client.request<Record<string, unknown>>("GET", "/margin", {
          sessionId: id,
        });
        return { ok: true, sessionId: id, margin };
      }),
  );

  server.registerTool(
    "get_position",
    {
      title: "Read position",
      description:
        "Read the current Phoenix position: base lots, virtual quote lots, mark price, entry price, position value, unrealized PnL and margin requirements.",
      inputSchema: {
        sessionId: sessionIdArg,
        assetId: z.number().int().optional().describe("Asset id. Defaults to the fixture market."),
      },
      annotations: { readOnlyHint: true },
    },
    ({ sessionId, assetId }) =>
      run("get_position", state, async () => {
        const id = resolveSession(state, sessionId);
        const query = assetId === undefined ? "" : `?assetId=${assetId}`;
        const position = await client.request<Record<string, unknown>>("GET", `/position${query}`, {
          sessionId: id,
        });
        return { ok: true, sessionId: id, position };
      }),
  );

  const orderRequest = (args: {
    side: "bid" | "ask";
    numBaseLots: number;
    priceInTicks: string | number;
    matchLimit?: number;
    minBaseLotsToFill?: number;
    lastValidSlot?: number;
  }) => ({
    side: args.side,
    numBaseLots: args.numBaseLots,
    priceInTicks: String(args.priceInTicks),
    matchLimit: args.matchLimit ?? 10,
    minBaseLotsToFill: args.minBaseLotsToFill ?? 1,
    lastValidSlot: args.lastValidSlot ?? 0,
  });

  server.registerTool(
    "simulate_order",
    {
      title: "Simulate an order (read-only)",
      description:
        "Run the full mandate + Phoenix CPI path without committing anything. Returns accepted/refused, the exact PRE and preview POST margin, preview position, refusal details (rule, actual vs limit, suggestion) and program logs. Nothing changes session state. Use this to test an order before execute_order.",
      inputSchema: orderArgs,
      annotations: { readOnlyHint: true },
    },
    (args) =>
      run("simulate_order", state, async () => {
        const id = resolveSession(state, args.sessionId);
        const request = orderRequest(args);
        const response = await client.request<Record<string, unknown>>("POST", "/simulate", {
          sessionId: id,
          body: request,
        });
        return { ok: true, sessionId: id, request, response };
      }),
  );

  const executeArgs = {
    ...orderArgs,
    operationId: z
      .string()
      .min(8)
      .max(128)
      .describe(
        "Stable operation id for this intended order. Generate it once, then reuse the exact same value for every retry or reconciliation of this order. Reusing it with a different payload returns a conflict; generating a new id can execute a second order.",
      ),
  };

  server.registerTool(
    "execute_order",
    {
      title: "Execute an order (commit or atomic rollback)",
      description:
        "Commit the order inside the local LiteSVM sandbox. Requires a caller-supplied operationId: the sandbox records the authoritative outcome against it, so retrying with the same id and payload replays the original result instead of executing twice. If any mandate rule fails post-trade, the whole transaction rolls back and the response carries the refusal plus the six-field state proof (trader bytes, mandate bytes, position, margin, counters, last slot). Returns PRE/POST margin, fill details and logs. No live order is ever sent.",
      inputSchema: executeArgs,
      annotations: { destructiveHint: true, idempotentHint: true },
    },
    (args) =>
      run("execute_order", state, async () => {
        const id = resolveSession(state, args.sessionId);
        const request = orderRequest(args);
        try {
          const response = await client.request<Record<string, unknown>>("POST", "/place", {
            sessionId: id,
            body: request,
            idempotencyKey: args.operationId,
          });
          return { ok: true, sessionId: id, operationId: args.operationId, request, response };
        } catch (error) {
          if (error instanceof SandboxHttpError && error.outcomeUnknown) {
            return {
              ok: false,
              sessionId: id,
              operationId: args.operationId,
              reconciliation: {
                action: "resubmit execute_order with the SAME operationId and payload",
                reason:
                  "the sandbox may have committed this order; the idempotency ledger will replay the authoritative result instead of executing twice",
              },
              error: {
                code: error.code,
                status: error.status,
                message: error.message,
                outcomeUnknown: true,
              },
            };
          }
          throw error;
        }
      }),
  );

  server.registerTool(
    "pause_agent",
    {
      title: "Pause the mandate",
      description:
        "Pause the active mandate. Guarded orders are refused before the Phoenix CPI until resume_agent is called.",
      inputSchema: { sessionId: sessionIdArg },
      annotations: { destructiveHint: false, idempotentHint: true },
    },
    ({ sessionId }) =>
      run("pause_agent", state, async () => {
        const id = resolveSession(state, sessionId);
        const response = await client.request<Record<string, unknown>>("POST", "/pause", {
          sessionId: id,
        });
        return { ok: true, sessionId: id, response };
      }),
  );

  server.registerTool(
    "resume_agent",
    {
      title: "Resume the mandate",
      description: "Resume a paused mandate so guarded orders can pass the checks again.",
      inputSchema: { sessionId: sessionIdArg },
      annotations: { destructiveHint: false, idempotentHint: true },
    },
    ({ sessionId }) =>
      run("resume_agent", state, async () => {
        const id = resolveSession(state, sessionId);
        const response = await client.request<Record<string, unknown>>("POST", "/resume", {
          sessionId: id,
        });
        return { ok: true, sessionId: id, response };
      }),
  );

  server.registerTool(
    "close_session",
    {
      title: "Close the session",
      description:
        "Close the active sandbox session. The VM is discarded; the adapter clears its active session.",
      inputSchema: { sessionId: sessionIdArg },
      annotations: { destructiveHint: true, idempotentHint: true },
    },
    ({ sessionId }) =>
      run("close_session", state, async () => {
        const id = resolveSession(state, sessionId);
        const response = await client.request<Record<string, unknown>>("POST", "/close", {
          sessionId: id,
        });
        // Only clear active state when the closed session IS the active one.
        if (state.sessionId === id) {
          state.sessionId = undefined;
          state.preset = null;
        }
        return { ok: true, closedSessionId: id, activeSessionId: state.sessionId ?? null, response };
      }),
  );

  server.registerTool(
    "reset_sandbox",
    {
      title: "Reset the sandbox fixture",
      description:
        "Rebuild the local fixture and reset state for the active session (real reset endpoint). Place/simulate budgets are not restored and reset has its own cap. Returns the fresh session, limits, margin and position.",
      inputSchema: { sessionId: sessionIdArg },
      annotations: { destructiveHint: true, idempotentHint: false },
    },
    ({ sessionId }) =>
      run("reset_sandbox", state, async () => {
        const id = resolveSession(state, sessionId);
        const response = await client.request<{
          session: { sessionId: string };
          [key: string]: unknown;
        }>("POST", "/reset", { sessionId: id });
        const resetSessionId = response.session.sessionId;
        // Preserve active-session identity: only follow the reset when the
        // active session was the one reset.
        if (state.sessionId === id) {
          state.sessionId = resetSessionId;
        }
        return {
          ok: true,
          resetSessionId,
          activeSessionId: state.sessionId ?? null,
          response,
        };
      }),
  );
}
