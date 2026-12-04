/**
 * Phase 7 acceptance: prove the judge experience end to end.
 * Frontend-created session -> separate MCP process attaches -> compliant
 * execution -> independent API verification -> risk-breach rollback evidence.
 *
 *   node mcp/tests/attach-e2e.mjs   (sandbox must be running)
 */
import path from "node:path";
import { fileURLToPath } from "node:url";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const BASE = (process.env.TETHERLINE_SANDBOX_URL ?? "http://127.0.0.1:8787").replace(/\/+$/, "");
const here = path.dirname(fileURLToPath(import.meta.url));
const entry = path.join(here, "..", "dist", "sandbox", "index.js");

const results = [];
const check = (label, pass, extra = "") => {
  results.push(Boolean(pass));
  console.log(`${pass ? "PASS" : "FAIL"} ${label}${extra ? ` — ${extra}` : ""}`);
};

async function api(method, route, sessionId, body) {
  const headers = { accept: "application/json" };
  if (body !== undefined) headers["content-type"] = "application/json";
  if (sessionId) headers["x-session-id"] = sessionId;
  const response = await fetch(`${BASE}${route}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  const payload = text ? JSON.parse(text) : null;
  if (!response.ok) {
    throw new Error(`${method} ${route} -> ${response.status}: ${text.slice(0, 200)}`);
  }
  return payload;
}

const env = Object.fromEntries(
  Object.entries(process.env).filter((entry) => entry[1] !== undefined),
);
const transport = new StdioClientTransport({ command: process.execPath, args: [entry], env });
const client = new Client({ name: "tetherline-attach-e2e", version: "0.1.0" });

const call = async (name, args = {}) => {
  const response = await client.callTool({ name, arguments: args });
  const text = response.content?.find((item) => item.type === "text")?.text ?? "{}";
  return { payload: JSON.parse(text), isError: response.isError === true };
};

try {
  // 1. Frontend-created session (exact API path the terminal proxy forwards).
  const created = await api("POST", "/session", undefined, { preset: "default" });
  const sessionId = created.session.sessionId;
  check("frontend-created session", typeof sessionId === "string" && sessionId.startsWith("s-"));

  // 2-3. Separate MCP process attaches to the frontend session.
  await client.connect(transport);
  let r = await call("attach_session", { sessionId });
  check("MCP attaches to frontend session", r.payload.sessionId === sessionId);
  r = await call("current_session");
  check("current_session matches attached id", r.payload.sessionId === sessionId);
  r = await call("get_limits", { sessionId });
  const maxBuy = String(r.payload.limits.mandate.maxBuyPriceTicks);
  check("limits readable through MCP", r.payload.limits.sessionId === sessionId);
  r = await call("get_margin", { sessionId });
  check("margin readable through MCP", r.payload.margin.sessionId === sessionId);
  r = await call("get_position", { sessionId });
  check("position readable through MCP", r.payload.position.sessionId === sessionId);

  // 4. Compliant order: simulate then execute through MCP.
  r = await call("simulate_order", { side: "bid", numBaseLots: 5, priceInTicks: maxBuy });
  check("MCP simulate accepted", r.payload.response.accepted === true);
  r = await call("execute_order", { side: "bid", numBaseLots: 1, priceInTicks: maxBuy });
  const committed = r.payload.response;
  check(
    "MCP execute committed",
    committed.accepted === true && committed.execution.committed === true,
  );

  // 5. Independent verification through the sandbox API.
  const after = await api("GET", "/limits", sessionId);
  check("independent read shows ordersUsed=1", after.mandate.ordersUsed === "1");

  // 6. Risk-breach session: attach + attempt + rollback evidence.
  const breach = await api("POST", "/session", undefined, { preset: "risk_breach" });
  const breachId = breach.session.sessionId;
  r = await call("attach_session", { sessionId: breachId, preset: "risk_breach" });
  check("MCP attaches to risk_breach session", r.payload.sessionId === breachId);
  const breachLimits = await api("GET", "/limits", breachId);
  const breachPrice = String(breachLimits.mandate.maxBuyPriceTicks);
  r = await call("execute_order", {
    side: "bid",
    numBaseLots: 1,
    priceInTicks: breachPrice,
    sessionId: breachId,
  });
  const rejected = r.payload.response;
  const state = rejected?.state ?? {};
  check("risk-breach execution rejected", rejected.accepted === false);
  check("rollback: trader bytes unchanged", state.traderBytesUnchanged === true);
  check("rollback: mandate bytes unchanged", state.mandateBytesUnchanged === true);
  check("rollback: position unchanged", state.positionUnchanged === true);
  check("rollback: margin unchanged", state.marginUnchanged === true);
  check(
    "rollback: counters unchanged",
    state.mandateCountersUnchanged === true &&
      state.ordersUsedBefore === state.ordersUsedAfter &&
      state.lastOrderSlotBefore === state.lastOrderSlotAfter,
  );
  const breachAfter = await api("GET", "/limits", breachId);
  check("independent read confirms ordersUsed=0", breachAfter.mandate.ordersUsed === "0");

  // 7. Cleanup: close active (breach) then the explicit default session.
  r = await call("close_session");
  check("close active session", r.payload.closedSessionId === breachId);
  r = await call("current_session");
  check("no active session after close", r.payload.sessionId === null);
  r = await call("close_session", { sessionId });
  check("close explicit inactive session", r.payload.closedSessionId === sessionId);
} catch (error) {
  console.error("ATTACH-E2E FAILURE:", error.message ?? error);
  results.push(false);
} finally {
  await client.close().catch(() => {});
}

const failed = results.filter((pass) => !pass).length;
console.log(`\n${results.length - failed}/${results.length} attach-e2e checks passed`);
if (failed > 0) process.exitCode = 1;
