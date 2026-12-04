export type SandboxPreset = "default" | "risk_breach";

export interface SandboxMcpConfig {
  /** Base URL of the local LiteSVM sandbox service (tools/sandbox.sh). */
  baseUrl: string;
  /** Optional session id to attach to at startup (e.g. one created in the terminal). */
  initialSessionId?: string;
  defaultPreset: SandboxPreset;
  timeoutMs: number;
  transport: "stdio" | "http";
  host: string;
  port: number;
  path: string;
}

export function loadSandboxConfig(env: NodeJS.ProcessEnv = process.env): SandboxMcpConfig {
  const preset: SandboxPreset =
    env.TETHERLINE_PRESET?.trim().toLowerCase() === "risk_breach" ? "risk_breach" : "default";
  const timeout = Number.parseInt(env.TETHERLINE_SANDBOX_TIMEOUT_MS ?? "55000", 10);
  return {
    baseUrl: (env.TETHERLINE_SANDBOX_URL?.trim() || "http://127.0.0.1:8787").replace(/\/+$/, ""),
    initialSessionId: env.TETHERLINE_SESSION_ID?.trim() || undefined,
    defaultPreset: preset,
    timeoutMs: Number.isFinite(timeout) && timeout > 0 ? timeout : 55000,
    transport:
      env.TETHERLINE_MCP_TRANSPORT?.trim().toLowerCase() === "http" ? "http" : "stdio",
    host: env.MCP_HOST?.trim() || "127.0.0.1",
    port: Number.parseInt(env.MCP_PORT ?? env.PORT ?? "3002", 10),
    path: env.MCP_PATH?.trim() || "/api/mcp",
  };
}

export function describeSandboxConfig(config: SandboxMcpConfig): string {
  return [
    `sandbox=${config.baseUrl}`,
    `transport=${config.transport}`,
    `preset=${config.defaultPreset}`,
    `session=${config.initialSessionId ?? "created on demand"}`,
  ].join(" ");
}
