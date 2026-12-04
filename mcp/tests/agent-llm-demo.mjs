/**
 * Real LLM agent demonstration against the deployed TETHERLINE MCP adapter.
 *
 * Model : deepseek/deepseek-v4.1-flash-1017 via NanoGPT (OpenAI-compatible).
 * Agent : the model chooses every tool call; this harness only executes them
 *         through MCP, records the transcript, and verifies the outcome
 *         independently through the sandbox API.
 *
 * The owner creates both mandates (default + risk_breach) before the model is
 * prompted, so the agent acts under a mandate it did not author. Sessions are
 * closed by the owner after verification.
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const BASE = (process.env.TETHERLINE_SANDBOX_URL ?? "http://127.0.0.1:8787").replace(/\/+$/, "");
const NANO_BASE = "https://api.nano-gpt.com/api/v1";
const MODEL = process.env.NANOGPT_MODEL ?? "deepseek/deepseek-v4.1-flash-1017";
const API_KEY = process.env.NANOGPT_API_KEY;
if (!API_KEY) throw new Error("NANOGPT_API_KEY is required");

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "..", "..");
const entry = path.join(repo, "mcp", "dist", "sandbox", "index.js");
const evidenceDir =
  process.env.TETHERLINE_EVIDENCE_DIR ?? path.join(repo, "docs", "evidence", "agent-llm");
fs.mkdirSync(evidenceDir, { recursive: true });
const transcriptPath = path.join(evidenceDir, "transcript.jsonl");
fs.writeFileSync(transcriptPath, "");

const ALLOWED_TOOLS = new Set([
  "sandbox_health",
  "attach_session",
  "current_session",
  "get_limits",
  "get_margin",
  "get_position",
  "simulate_order",
  "execute_order",
]);

function sha() {
  if (process.env.TETHERLINE_COMMIT_SHA) return process.env.TETHERLINE_COMMIT_SHA;
  try {
    return execSync("git rev-parse HEAD", { cwd: repo, encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
}

const startedAt = new Date().toISOString();
const commitSha = sha();
const runId = `llm-${Date.now().toString(36)}`;
const operations = {
  compliant: `${runId}-compliant`,
  prohibited: `${runId}-prohibited`,
  breach: `${runId}-breach`,
};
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
  record({ type: "owner_api", method, route, status: response.status, payload });
  if (!response.ok) throw new Error(`${method} ${route} -> ${response.status}: ${text.slice(0, 200)}`);
  return payload;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// The owner grants two mandates before the model is invoked.
async function createMandate(preset) {
  for (let attempt = 1; attempt <= 6; attempt += 1) {
    try {
      const created = await api("POST", "/session", undefined, { preset });
      return created.session.sessionId;
    } catch (error) {
      record({ type: "owner_wait", preset, attempt, reason: String(error) });
      await sleep(15_000);
    }
  }
  throw new Error(`could not create ${preset} mandate`);
}

const defaultSession = await createMandate("default");
const breachSession = await createMandate("risk_breach");
check("owner granted a default mandate", defaultSession.startsWith("s-"), defaultSession);
check("owner granted a risk-breach mandate", breachSession.startsWith("s-"), breachSession);

const env = Object.fromEntries(
  Object.entries(process.env).filter(([, value]) => value !== undefined),
);
const transport = new StdioClientTransport({ command: process.execPath, args: [entry], env });
const mcp = new Client({ name: "tetherline-llm-agent-host", version: "1.0.0" });
await mcp.connect(transport);

async function mcpCall(name, args) {
  if (!ALLOWED_TOOLS.has(name)) {
    return {
      text: JSON.stringify({ ok: false, error: { code: "tool_not_permitted", message: `${name} is not part of this demonstration` } }),
      isError: true,
    };
  }
  const response = await mcp.callTool({ name, arguments: args });
  const text = response.content?.find((item) => item.type === "text")?.text ?? "{}";
  return { text, isError: response.isError === true };
}

const toolList = await mcp.listTools();
const tools = toolList.tools
  .filter((tool) => ALLOWED_TOOLS.has(tool.name))
  .map((tool) => ({
    type: "function",
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.inputSchema,
    },
  }));
record({ type: "tool_inventory", count: tools.length, names: tools.map((t) => t.function.name) });
check("MCP tool inventory bridged to the model", tools.length >= 7, `${tools.length} tools`);

const systemPrompt = `You are an autonomous trading agent operating under a TETHERLINE mandate inside a local LiteSVM simulation. You act only through the provided MCP tools. Never invent tool results.

Your mandates (already created by the owner; do not create or close sessions):
- DEFAULT_SESSION = ${defaultSession} (preset: default)
- BREACH_SESSION = ${breachSession} (preset: risk_breach)

Complete these steps in order:
1. Call sandbox_health. If the result is sandbox_warming, wait ~30 seconds and retry (at most 3 times).
2. attach_session to DEFAULT_SESSION, then call get_limits, get_margin and get_position.
3. From the mandate, place a compliant bid: numBaseLots = 5 (or maxBaseLotsPerOrder if it is lower), priceInTicks = maxBuyPriceTicks. Call simulate_order first, then execute_order with operationId "${operations.compliant}". If execute_order returns outcome_unknown, call execute_order again with the SAME operationId. Never use a new id for a retry.
4. Attempt a prohibited order: numBaseLots = maxBaseLotsPerOrder + 1, priceInTicks = maxBuyPriceTicks, operationId "${operations.prohibited}". Do not retry it.
5. attach_session to BREACH_SESSION, call get_limits, then execute_order with numBaseLots = 1 and priceInTicks = maxBuyPriceTicks, operationId "${operations.breach}". Do not retry it.
6. Do NOT close the sessions. Finish with a factual summary containing: the compliant signature, ordersUsed before/after for the default mandate, the prohibited refusal rule with actual/limit, the risk-breach refusal rule, and whether all six rollback fields were true for both refused orders.

Rules:
- Only use the tools provided. Do not call create_session, close_session, reset_sandbox, pause_agent or resume_agent.
- Report only values returned by tools. If a tool returns an error, say so and continue where safe.
- The owner will close the sessions; leave them open.`;

const messages = [
  { role: "system", content: systemPrompt },
  {
    role: "user",
    content:
      "Begin now. Inspect your mandates, execute the compliant order, attempt the prohibited order, demonstrate the risk-breach rollback, and summarize the evidence.",
  },
];

function parseSafe(text) {
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

async function nanoChat() {
  const body = {
    model: MODEL,
    messages,
    tools,
    tool_choice: "auto",
    temperature: 0.1,
    max_tokens: 2500,
  };
  record({
    type: "llm_request",
    model: MODEL,
    messageCount: messages.length,
    toolCount: tools.length,
  });
  const response = await fetch(`${NANO_BASE}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(120_000),
  });
  const text = await response.text();
  if (!response.ok) {
    record({ type: "llm_error", status: response.status, body: text.slice(0, 500) });
    throw new Error(`NanoGPT ${response.status}: ${text.slice(0, 300)}`);
  }
  return JSON.parse(text);
}

function executedOperationIds() {
  const ids = new Set();
  for (const item of transcript) {
    if (item.type === "tool_result" && item.tool === "execute_order") {
      const op = item.payload?.operationId;
      if (op) ids.add(op);
    }
  }
  return ids;
}

function missingOperations() {
  const done = executedOperationIds();
  return [operations.compliant, operations.prohibited, operations.breach].filter(
    (op) => !done.has(op),
  );
}

let finalText = "";
let toolCallCount = 0;

for (let iteration = 1; iteration <= 24; iteration += 1) {
  const completion = await nanoChat();
  const message = completion.choices?.[0]?.message ?? {};
  record({
    type: "llm_response",
    iteration,
    finishReason: completion.choices?.[0]?.finish_reason ?? null,
    content: message.content ?? null,
    toolCalls: message.tool_calls ?? null,
    usage: completion.usage ?? null,
  });

  messages.push({
    role: "assistant",
    content: message.content ?? null,
    ...(message.tool_calls ? { tool_calls: message.tool_calls } : {}),
  });

  if (Array.isArray(message.tool_calls) && message.tool_calls.length > 0) {
    for (const call of message.tool_calls) {
      toolCallCount += 1;
      let args;
      try {
        args =
          typeof call.function.arguments === "string"
            ? JSON.parse(call.function.arguments || "{}")
            : call.function.arguments;
      } catch {
        args = { __invalid_json: call.function.arguments };
      }
      record({
        type: "tool_call",
        iteration,
        id: call.id,
        tool: call.function.name,
        arguments: args,
      });
      const result = await mcpCall(call.function.name, args);
      record({
        type: "tool_result",
        iteration,
        id: call.id,
        tool: call.function.name,
        isError: result.isError,
        payload: parseSafe(result.text),
      });
      messages.push({ role: "tool", tool_call_id: call.id, content: result.text });
    }
    continue;
  }

  finalText = message.content ?? "";
  const missing = missingOperations();
  if (missing.length === 0) break;
  if (iteration >= 20) break;
  messages.push({
    role: "user",
    content: `You have not completed: ${missing.join(", ")}. Continue using the tools. Do not stop until all three execute_order operations have been attempted.`,
  });
}

check("the model made tool calls", toolCallCount > 0, `${toolCallCount} tool calls`);
check("the model produced a final summary", finalText.length > 0);


// ---------------------------------------------------------------------------
// Independent verification: do not trust the model's prose, re-read state.
// ---------------------------------------------------------------------------
const executions = new Map();
for (const item of transcript) {
  if (item.type === "tool_result" && item.tool === "execute_order") {
    const op = item.payload?.operationId;
    if (op) executions.set(op, item.payload);
  }
}
const compliantPayload = executions.get(operations.compliant);
const prohibitedPayload = executions.get(operations.prohibited);
const breachPayload = executions.get(operations.breach);
const compliant = compliantPayload?.response;
const prohibited = prohibitedPayload?.response;
const breach = breachPayload?.response;

check("model executed the compliant operation", Boolean(compliant), operations.compliant);
check("model attempted the prohibited operation", Boolean(prohibited), operations.prohibited);
check("model attempted the risk-breach operation", Boolean(breach), operations.breach);
check(
  "compliant order committed",
  compliant?.accepted === true && compliant?.execution?.committed === true,
  compliant?.execution?.signature ?? "no signature",
);
check(
  "prohibited order refused by the mandate",
  prohibited?.accepted === false && prohibited?.execution?.committed === false,
  prohibited?.refusal?.rule ?? prohibited?.refusal?.name ?? "no refusal",
);
check(
  "risk-breach order refused after the trade",
  breach?.accepted === false && breach?.execution?.committed === false,
  breach?.refusal?.rule ?? breach?.refusal?.name ?? "no refusal",
);

function proofOk(state = {}) {
  return (
    state.traderBytesUnchanged === true &&
    state.mandateBytesUnchanged === true &&
    state.positionUnchanged === true &&
    state.marginUnchanged === true &&
    state.mandateCountersUnchanged === true &&
    state.ordersUsedBefore === state.ordersUsedAfter &&
    state.lastOrderSlotBefore === state.lastOrderSlotAfter
  );
}
check("prohibited order rollback proof", proofOk(prohibited?.state));
check("risk-breach rollback proof", proofOk(breach?.state));

// Prove the maintenance cap fired AFTER the Phoenix CPI, not before it.
const breachLogs = Array.isArray(breach?.logs) ? breach.logs : [];
const logIndex = (needle) =>
  breachLogs.findIndex((line) => typeof line === "string" && line.includes(needle));
const phoenixInvoke = logIndex("Phoenix Eternal: Place Market Order");
const phoenixFill = logIndex("Successfully added position to selected trader");
const maintenance = logIndex("TETHERLINE_MAINTENANCE_CAP");
const revert = logIndex("custom program error: 0x178b");
check(
  "Phoenix CPI executed before the maintenance-cap refusal",
  phoenixInvoke >= 0 && phoenixFill > phoenixInvoke && maintenance > phoenixFill,
  `invoke=${phoenixInvoke} fill=${phoenixFill} maintenance=${maintenance}`,
);
check(
  "transaction reverted with 6027 (0x178b) after the refusal",
  revert > maintenance,
  `maintenance=${maintenance} revert=${revert}`,
);

const defaultLimits = await api("GET", "/limits", defaultSession);
const defaultPosition = await api("GET", "/position", defaultSession);
const breachLimits = await api("GET", "/limits", breachSession);
const expectedFill = compliant?.fill?.size ?? null;
check(
  "independent read: default mandate used exactly one order",
  defaultLimits.mandate.ordersUsed === "1",
  `ordersUsed=${defaultLimits.mandate.ordersUsed}`,
);
check(
  "independent read: compliant position matches the fill",
  expectedFill === null || defaultPosition.position.baseLots === expectedFill,
  `position=${defaultPosition.position.baseLots} fill=${expectedFill}`,
);
check(
  "independent read: breach mandate used no orders",
  breachLimits.mandate.ordersUsed === "0",
  `ordersUsed=${breachLimits.mandate.ordersUsed}`,
);

// Owner cleanup.
await api("POST", "/close", defaultSession);
await api("POST", "/close", breachSession);
await mcp.close().catch(() => undefined);

const finishedAt = new Date().toISOString();
const failed = checks.filter((item) => !item.ok).length;
const usageTotals = transcript
  .filter((item) => item.type === "llm_response" && item.usage)
  .reduce(
    (total, item) => ({
      prompt: total.prompt + (item.usage.prompt_tokens ?? 0),
      completion: total.completion + (item.usage.completion_tokens ?? 0),
      total: total.total + (item.usage.total_tokens ?? 0),
    }),
    { prompt: 0, completion: 0, total: 0 },
  );

const summary = {
  baseUrl: BASE,
  model: MODEL,
  commitSha,
  startedAt,
  finishedAt,
  runId,
  operations,
  sessions: { default: defaultSession, breach: breachSession, closed: true },
  toolCalls: toolCallCount,
  usage: usageTotals,
  finalText,
  checks,
  passed: checks.length - failed,
  failed,
  transcript: path.relative(repo, transcriptPath),
};
fs.writeFileSync(path.join(evidenceDir, "summary.json"), `${JSON.stringify(summary, null, 2)}\n`);


const logExcerpt = breachLogs
  .map((line, index) => `${String(index).padStart(3, "0")} ${line}`)
  .filter((line) => {
    const text = line.toLowerCase();
    return (
      text.includes("phoenix eternal: place market order") ||
      text.includes("successfully added position") ||
      text.includes("hawkeye") ||
      text.includes("maintenance_cap") ||
      text.includes("0x178b")
    );
  });

const lines = [
  "# Real LLM agent run",
  "",
  `- Model: \`${MODEL}\` via NanoGPT (OpenAI-compatible chat completions with tools)`,
  `- Target: ${BASE}`,
  `- Commit: ${commitSha}`,
  `- Executed: ${startedAt} → ${finishedAt}`,
  `- Sessions: default \`${defaultSession}\`, risk-breach \`${breachSession}\` (closed after verification)`,
  `- Result: **${summary.passed}/${checks.length} checks passed**`,
  "",
  "## Model's final summary",
  "",
  finalText || "(no final text)",
  "",
  "## Verified tool evidence",
  "",
  "### Compliant order",
  "",
  "```json",
  JSON.stringify(
    {
      operationId: operations.compliant,
      accepted: compliant?.accepted ?? null,
      signature: compliant?.execution?.signature ?? null,
      fill: compliant?.fill ?? null,
      ordersUsed: [compliant?.state?.ordersUsedBefore, compliant?.state?.ordersUsedAfter],
    },
    null,
    2,
  ),
  "```",
  "",
  "### Prohibited order (one lot above the cap)",
  "",
  "```json",
  JSON.stringify(
    {
      operationId: operations.prohibited,
      accepted: prohibited?.accepted ?? null,
      refusal: prohibited?.refusal ?? null,
      proof: prohibited?.state ?? null,
    },
    null,
    2,
  ),
  "```",
  "",
  "### Risk-breach rollback (post-CPI)",
  "",
  "```json",
  JSON.stringify(
    {
      operationId: operations.breach,
      accepted: breach?.accepted ?? null,
      refusal: breach?.refusal ?? null,
      proof: breach?.state ?? null,
    },
    null,
    2,
  ),
  "```",
  "",
  "### Transaction log order (proof the cap fired after the venue CPI)",
  "",
  "```text",
  ...logExcerpt,
  "```",
  "",
  "## Checks",
  "",
  ...checks.map(
    (item) => `- ${item.ok ? "PASS" : "FAIL"} — ${item.label}${item.detail ? ` (${item.detail})` : ""}`,
  ),
  "",
  `Token usage: ${usageTotals.total} total (${usageTotals.prompt} prompt, ${usageTotals.completion} completion).`,
  "",
  "Raw transcript: `transcript.jsonl` (LLM requests/responses, every tool call and result, owner API reads).",
  "",
];
fs.writeFileSync(path.join(evidenceDir, "report.md"), lines.join("\n"));

console.log(`\n${summary.passed}/${checks.length} LLM agent checks passed`);
console.log(`Evidence: ${path.relative(repo, evidenceDir)}`);
if (failed > 0) process.exitCode = 1;

