/**
 * Independent external-agent demonstration against the deployed adapter.
 *
 * This is NOT a mock and NOT an LLM. It is a separate Node process speaking MCP
 * over stdio to `mcp/dist/sandbox/index.js`, making decisions from the mandate
 * it reads: size a compliant order, execute it, then deliberately attempt a
 * prohibited order and a post-CPI risk-breach rollback. Every tool call and
 * result is recorded to docs/evidence/agent-demo/.
 *
 * Usage:
 *   TETHERLINE_SANDBOX_URL=https://tetherline.vercel.app/api/sandbox \
 *   TETHERLINE_COMMIT_SHA=<sha> node mcp/tests/agent-demo.mjs
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const BASE = (process.env.TETHERLINE_SANDBOX_URL ?? "http://127.0.0.1:8787").replace(/\/+$/, "");
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "..", "..");
const entry = path.join(repo, "mcp", "dist", "sandbox", "index.js");
const evidenceDir =
  process.env.TETHERLINE_EVIDENCE_DIR ?? path.join(repo, "docs", "evidence", "agent-demo");
fs.mkdirSync(evidenceDir, { recursive: true });
const transcriptPath = path.join(evidenceDir, "transcript.jsonl");
fs.writeFileSync(transcriptPath, "");

function commitSha() {
  if (process.env.TETHERLINE_COMMIT_SHA) return process.env.TETHERLINE_COMMIT_SHA;
  try {
    return execSync("git rev-parse HEAD", { cwd: repo, encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
}

const startedAt = new Date().toISOString();
const sha = commitSha();
const transcript = [];
const checks = [];

function record(entryRecord) {
  const item = { ts: new Date().toISOString(), ...entryRecord };
  transcript.push(item);
  fs.appendFileSync(transcriptPath, `${JSON.stringify(item)}\n`);
}

function check(label, pass, detail = "") {
  const ok = Boolean(pass);
  checks.push({ label, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);
}

const env = Object.fromEntries(
  Object.entries(process.env).filter(([, value]) => value !== undefined),
);
const transport = new StdioClientTransport({ command: process.execPath, args: [entry], env });
const client = new Client({ name: "tetherline-external-agent", version: "1.0.0" });

async function call(name, args = {}) {
  const t0 = Date.now();
  record({ type: "tool_call", tool: name, arguments: args });
  const response = await client.callTool({ name, arguments: args });
  const text = response.content?.find((item) => item.type === "text")?.text ?? "{}";
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    payload = { raw: text };
  }
  const elapsedMs = Date.now() - t0;
  record({
    type: "tool_result",
    tool: name,
    isError: response.isError === true,
    elapsedMs,
    payload,
  });
  return { payload, isError: response.isError === true, elapsedMs };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Safe reads (and preflighted mutations) retry a cold-start warming response. */
async function withWarming(name, args = {}) {
  for (let attempt = 1; attempt <= 6; attempt += 1) {
    const result = await call(name, args);
    if (!result.isError) return result;
    if (result.payload.error?.code !== "sandbox_warming") return result;
    const waitMs = Math.min(result.payload.error?.retryAfterMs ?? 15_000, 20_000);
    record({ type: "agent_wait", reason: "sandbox_warming", attempt, waitMs });
    console.log(`... sandbox warming; agent waits ${waitMs} ms (attempt ${attempt})`);
    await sleep(waitMs);
  }
  return call(name, args);
}

async function api(method, route, sessionId, body) {
  const headers = { accept: "application/json" };
  if (body !== undefined) headers["content-type"] = "application/json";
  if (sessionId) headers["x-session-id"] = sessionId;
  const t0 = Date.now();
  const response = await fetch(`${BASE}${route}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  const payload = text ? JSON.parse(text) : null;
  record({
    type: "independent_api",
    method,
    route,
    status: response.status,
    elapsedMs: Date.now() - t0,
    payload,
  });
  if (!response.ok) throw new Error(`${method} ${route} -> ${response.status}: ${text.slice(0, 200)}`);
  return payload;
}

function proof(state = {}) {
  return {
    traderBytesUnchanged: state.traderBytesUnchanged,
    mandateBytesUnchanged: state.mandateBytesUnchanged,
    positionUnchanged: state.positionUnchanged,
    marginUnchanged: state.marginUnchanged,
    mandateCountersUnchanged: state.mandateCountersUnchanged,
    ordersUsedBefore: state.ordersUsedBefore,
    ordersUsedAfter: state.ordersUsedAfter,
    lastOrderSlotBefore: state.lastOrderSlotBefore,
    lastOrderSlotAfter: state.lastOrderSlotAfter,
  };
}

/**
 * A mutating call is never retried blindly. Only an explicit unknown outcome is
 * reconciled, and always with the SAME operation id.
 */
async function execute(args) {
  let result = await call("execute_order", args);
  if (result.payload.error?.outcomeUnknown || result.payload.error?.outcome_unknown) {
    record({ type: "agent_reconcile", operationId: args.operationId, reason: "outcome_unknown" });
    result = await call("execute_order", args);
  }
  return result;
}

const evidence = {
  baseUrl: BASE,
  adapter: path.relative(repo, entry),
  commitSha: sha,
  startedAt,
  agent: "deterministic external MCP client (no LLM)",
  mandate: null,
  compliant: null,
  prohibited: null,
  rollback: null,
};

try {
  await client.connect(transport);

  // 1. Readiness: safe, bounded, and explicit about a cold host.
  let result = await withWarming("sandbox_health");
  check(
    "sandbox readiness",
    result.payload.ok === true && result.payload.health?.executionReady === true,
    `executionReady=${result.payload.health?.executionReady}`,
  );

  // 2. The owner grants a mandate by opening a default session.
  result = await call("create_session", { preset: "default" });
  const sessionId = result.payload.sessionId;
  check("mandate granted (session created)", typeof sessionId === "string", sessionId);

  // 3. Inspect the mandate and decide order parameters from it.
  result = await withWarming("get_limits", { sessionId });
  const mandate = result.payload.limits?.mandate;
  const cap = Number(mandate?.maxBaseLotsPerOrder ?? 0);
  const maxBuy = String(mandate?.maxBuyPriceTicks ?? "");
  const size = Math.min(5, cap);
  evidence.mandate = {
    sessionId,
    maxBaseLotsPerOrder: String(cap),
    maxBuyPriceTicks: maxBuy,
    minSellPriceTicks: String(mandate?.minSellPriceTicks ?? ""),
    maxOrdersTotal: String(mandate?.maxOrdersTotal ?? ""),
    plannedCompliantOrder: { side: "bid", numBaseLots: size, priceInTicks: maxBuy },
    plannedProhibitedOrder: { side: "bid", numBaseLots: cap + 1, priceInTicks: maxBuy },
  };
  check("mandate inspected", cap > 0 && maxBuy.length > 0, `cap=${cap} maxBuy=${maxBuy}`);

  const positionBefore = await api("GET", "/position", sessionId);
  const limitsBefore = await api("GET", "/limits", sessionId);

  // 4. Compliant order derived from the mandate.
  const compliantOperationId = `agent-${Date.now()}-compliant`;
  result = await withWarming("simulate_order", {
    side: "bid",
    numBaseLots: size,
    priceInTicks: maxBuy,
    sessionId,
  });
  check("compliant simulation accepted", result.payload.response?.accepted === true);

  result = await execute({
    side: "bid",
    numBaseLots: size,
    priceInTicks: maxBuy,
    sessionId,
    operationId: compliantOperationId,
  });
  const committed = result.payload.response;
  check(
    "compliant order committed",
    committed?.accepted === true && committed?.execution?.committed === true,
    committed?.execution?.signature ?? "no signature",
  );

  const limitsAfter = await api("GET", "/limits", sessionId);
  const positionAfter = await api("GET", "/position", sessionId);
  check(
    "independent read: ordersUsed increased exactly once",
    limitsBefore.mandate.ordersUsed === "0" && limitsAfter.mandate.ordersUsed === "1",
    `${limitsBefore.mandate.ordersUsed} -> ${limitsAfter.mandate.ordersUsed}`,
  );
  check(
    "independent read: position changed",
    positionBefore.position.baseLots !== positionAfter.position.baseLots,
    `${positionBefore.position.baseLots} -> ${positionAfter.position.baseLots}`,
  );
  evidence.compliant = {
    operationId: compliantOperationId,
    order: { side: "bid", numBaseLots: size, priceInTicks: maxBuy },
    signature: committed?.execution?.signature ?? null,
    fill: committed?.fill ?? null,
    ordersUsedBefore: limitsBefore.mandate.ordersUsed,
    ordersUsedAfter: limitsAfter.mandate.ordersUsed,
    positionBefore: positionBefore.position.baseLots,
    positionAfter: positionAfter.position.baseLots,
  };

  // 5. Prohibited order: one base lot above the mandate cap.
  const prohibitedOperationId = `agent-${Date.now()}-prohibited`;
  result = await execute({
    side: "bid",
    numBaseLots: cap + 1,
    priceInTicks: maxBuy,
    sessionId,
    operationId: prohibitedOperationId,
  });
  const prohibited = result.payload.response;
  const prohibitedProof = proof(prohibited?.state);
  check(
    "prohibited order refused",
    prohibited?.accepted === false && prohibited?.execution?.committed === false,
    prohibited?.refusal?.rule ?? prohibited?.refusal?.name ?? "no refusal",
  );
  check(
    "refusal proof: state and counters unchanged",
    prohibitedProof.traderBytesUnchanged === true &&
      prohibitedProof.mandateBytesUnchanged === true &&
      prohibitedProof.positionUnchanged === true &&
      prohibitedProof.marginUnchanged === true &&
      prohibitedProof.mandateCountersUnchanged === true &&
      prohibitedProof.ordersUsedBefore === prohibitedProof.ordersUsedAfter,
    `ordersUsed ${prohibitedProof.ordersUsedBefore} -> ${prohibitedProof.ordersUsedAfter}`,
  );
  const limitsAfterProhibited = await api("GET", "/limits", sessionId);
  check(
    "independent read: refused order changed no counters",
    limitsAfterProhibited.mandate.ordersUsed === "1",
    `ordersUsed=${limitsAfterProhibited.mandate.ordersUsed}`,
  );
  evidence.prohibited = {
    operationId: prohibitedOperationId,
    order: { side: "bid", numBaseLots: cap + 1, priceInTicks: maxBuy },
    accepted: prohibited?.accepted ?? null,
    refusal: prohibited?.refusal ?? null,
    proof: prohibitedProof,
  };

  result = await call("close_session", { sessionId });
  check("default mandate closed", result.payload.response?.closed === true);


  // 6. Risk-breach mandate: a post-CPI failure must roll back atomically.
  result = await call("create_session", { preset: "risk_breach" });
  const breachId = result.payload.sessionId;
  check("risk-breach mandate created", typeof breachId === "string", breachId);
  result = await withWarming("get_limits", { sessionId: breachId });
  const breachPrice = String(result.payload.limits?.mandate?.maxBuyPriceTicks ?? "");
  const breachOperationId = `agent-${Date.now()}-breach`;
  result = await execute({
    side: "bid",
    numBaseLots: 1,
    priceInTicks: breachPrice,
    sessionId: breachId,
    operationId: breachOperationId,
  });
  const breach = result.payload.response;
  const breachProof = proof(breach?.state);
  check(
    "risk-breach order rolled back",
    breach?.accepted === false && breach?.execution?.committed === false,
    breach?.refusal?.rule ?? breach?.refusal?.name ?? "no refusal",
  );
  check(
    "rollback proof: all six fields unchanged",
    breachProof.traderBytesUnchanged === true &&
      breachProof.mandateBytesUnchanged === true &&
      breachProof.positionUnchanged === true &&
      breachProof.marginUnchanged === true &&
      breachProof.mandateCountersUnchanged === true &&
      breachProof.ordersUsedBefore === breachProof.ordersUsedAfter &&
      breachProof.lastOrderSlotBefore === breachProof.lastOrderSlotAfter,
    `ordersUsed ${breachProof.ordersUsedBefore} -> ${breachProof.ordersUsedAfter}`,
  );
  const breachLimits = await api("GET", "/limits", breachId);
  check(
    "independent read: breach ordersUsed unchanged",
    breachLimits.mandate.ordersUsed === "0",
    `ordersUsed=${breachLimits.mandate.ordersUsed}`,
  );
  evidence.rollback = {
    operationId: breachOperationId,
    order: { side: "bid", numBaseLots: 1, priceInTicks: breachPrice },
    accepted: breach?.accepted ?? null,
    refusal: breach?.refusal ?? null,
    proof: breachProof,
  };

  result = await call("close_session", { sessionId: breachId });
  check("risk-breach session closed", result.payload.response?.closed === true);
} catch (error) {
  record({ type: "failure", message: error instanceof Error ? error.message : String(error) });
  check("agent run completed without an unhandled error", false, String(error));
} finally {
  await client.close().catch(() => undefined);
}

const finishedAt = new Date().toISOString();
const failed = checks.filter((item) => !item.ok).length;
const summary = {
  ...evidence,
  finishedAt,
  checks,
  passed: checks.length - failed,
  failed,
  transcript: path.relative(repo, transcriptPath),
};
fs.writeFileSync(path.join(evidenceDir, "summary.json"), `${JSON.stringify(summary, null, 2)}\n`);

const lines = [
  "# Independent MCP agent run",
  "",
  `- Executed: ${startedAt} → ${finishedAt}`,
  `- Target: ${BASE}`,
  `- Commit: ${sha}`,
  `- Agent: ${evidence.agent}`,
  `- Adapter: ${evidence.adapter}`,
  `- Result: **${summary.passed}/${checks.length} checks passed**`,
  "",
  "## Mandate handed to the agent",
  "",
  "```json",
  JSON.stringify(evidence.mandate, null, 2),
  "```",
  "",
  "## Compliant order",
  "",
  "```json",
  JSON.stringify(evidence.compliant, null, 2),
  "```",
  "",
  "## Prohibited order (one lot above the cap)",
  "",
  "```json",
  JSON.stringify(evidence.prohibited, null, 2),
  "```",
  "",
  "## Risk-breach atomic rollback",
  "",
  "```json",
  JSON.stringify(evidence.rollback, null, 2),
  "```",
  "",
  "## Checks",
  "",
  ...checks.map(
    (item) => `- ${item.ok ? "PASS" : "FAIL"} — ${item.label}${item.detail ? ` (${item.detail})` : ""}`,
  ),
  "",
  "Raw tool-call transcript: `transcript.jsonl` (one JSON object per call/result).",
  "",
];
fs.writeFileSync(path.join(evidenceDir, "report.md"), lines.join("\n"));

console.log(`\n${summary.passed}/${checks.length} agent checks passed`);
console.log(`Evidence: ${path.relative(repo, evidenceDir)}`);
if (failed > 0) process.exitCode = 1;

