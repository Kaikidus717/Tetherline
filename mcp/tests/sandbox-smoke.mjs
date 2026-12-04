/**
 * End-to-end smoke test for the sandbox-backed MCP adapter.
 *
 * Spawns dist/sandbox/index.js over MCP stdio, then exercises every tool
 * against the live local sandbox (tools/sandbox.sh must be running).
 *
 *   cd mcp && node tests/sandbox-smoke.mjs
 */
import path from "node:path";
import { fileURLToPath } from "node:url";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const entry = path.join(here, "..", "dist", "sandbox", "index.js");

// Forward the full environment: the SDK's stdio transport only passes a safe
// subset by default, and the adapter needs TETHERLINE_SANDBOX_URL et al.
const env = Object.fromEntries(
  Object.entries(process.env).filter((entry) => entry[1] !== undefined),
);
const transport = new StdioClientTransport({ command: process.execPath, args: [entry], env });
const client = new Client({ name: "tetherline-sandbox-smoke", version: "0.1.0" });

const results = [];
const check = (label, pass, extra = "") => {
  results.push({ label, pass: Boolean(pass) });
  console.log(`${pass ? "PASS" : "FAIL"} ${label}${extra ? ` — ${extra}` : ""}`);
};

const call = async (name, args = {}) => {
  const response = await client.callTool({ name, arguments: args });
  const text = response.content?.find((item) => item.type === "text")?.text ?? "{}";
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    payload = { raw: text };
  }
  return { payload, isError: response.isError === true };
};

try {
  await client.connect(transport);

  const tools = await client.listTools();
  check("tool inventory (13 tools)", tools.tools.length >= 13, `${tools.tools.length} tools`);

  let result = await call("sandbox_health");
  for (let attempt = 1; attempt <= 6 && !(result.payload.ok === true); attempt += 1) {
    const waitMs = Math.min(result.payload.error?.retryAfterMs ?? 10_000, 15_000);
    console.log(
      `... sandbox_warming (attempt ${attempt}), retrying in ${waitMs}ms: ${result.payload.error?.message ?? ""}`,
    );
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    result = await call("sandbox_health");
  }
  check("sandbox_health", result.payload.ok === true && result.payload.health?.ok === true);

  result = await call("create_session", { preset: "default" });
  const sessionId = result.payload.sessionId;
  check("create_session", typeof sessionId === "string" && sessionId.length > 0, sessionId);

  result = await call("get_limits");
  const mandate = result.payload.limits?.mandate;
  check(
    "get_limits",
    Boolean(mandate),
    mandate ? `maxBaseLotsPerOrder=${mandate.maxBaseLotsPerOrder}` : "",
  );

  const price = String(mandate?.maxBuyPriceTicks ?? "100500");

  result = await call("simulate_order", { side: "bid", numBaseLots: 5, priceInTicks: price });
  check("simulate_order accepted", result.payload.response?.accepted === true);

  const operationId = `smoke-${Date.now()}-order`;
  result = await call("execute_order", {
    side: "bid",
    numBaseLots: 1,
    priceInTicks: price,
    operationId,
  });
  const signature = result.payload.response?.execution?.signature;
  check(
    "execute_order committed",
    result.payload.response?.accepted === true &&
      result.payload.response?.execution?.committed === true &&
      result.payload.operationId === operationId,
  );

  // The same operation id and payload must replay the stored result.
  result = await call("execute_order", {
    side: "bid",
    numBaseLots: 1,
    priceInTicks: price,
    operationId,
  });
  check(
    "execute_order replayed the original execution",
    result.payload.response?.execution?.signature === signature,
  );
  result = await call("get_limits");
  check(
    "replay did not execute a second order",
    result.payload.limits?.mandate?.ordersUsed === "1",
  );

  result = await call("execute_order", { side: "bid", numBaseLots: 1, priceInTicks: price });
  check(
    "execute_order requires an operationId",
    result.isError === true,
  );

  result = await call("pause_agent");
  check("pause_agent", result.payload.response?.paused === true);

  result = await call("resume_agent");
  check("resume_agent", result.payload.response?.paused === false);

  result = await call("get_margin");
  check("get_margin", result.payload.margin?.margin?.collateralQuoteLots !== undefined);

  result = await call("get_position");
  check("get_position", result.payload.position?.position?.baseLots !== undefined);

  result = await call("current_session");
  check("current_session", result.payload.sessionId === sessionId);

  result = await call("reset_sandbox");
  check("reset_sandbox", result.payload.response?.reset === true);

  result = await call("close_session");
  check("close_session", result.payload.response?.closed === true);

  result = await call("get_limits");
  check(
    "no-session error surfaced",
    result.isError === true && result.payload.error?.code === "no_session",
  );
} catch (error) {
  console.error("SMOKE FAILURE:", error);
  process.exitCode = 1;
} finally {
  await client.close().catch(() => {});
}

const failed = results.filter((entry) => !entry.pass).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
if (failed > 0) process.exitCode = 1;
