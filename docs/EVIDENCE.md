# TETHERLINE evidence pack (2026-12-04)

This file preserves the exact artifacts a judge needs to reproduce or audit the claims in the
README. Nothing here is inferred: every result below was produced by a command in this repository
against the deployed stack or the committed pinned binaries.

## Current production build

| Field | Value |
|---|---|
| Current `main` | `76da0b7` (docs/test-only commit after the UI freeze) |
| Current production UI/runtime | `b191a74` (the seven UI commits, `949bf81` … `b191a74`) |
| UI commit CI | https://github.com/Kaikidus717/Tetherline/actions/runs/47466835967 — success |
| Current CI | https://github.com/Kaikidus717/Tetherline/actions/runs/47498144054 — success (rust, typescript, integration) |
| Vercel | `tetherline-iq5hstnkc-kaikidus717s-projects.vercel.app` — Ready, production (from `76da0b7`) |
| Render | `dep-dc9sg649` — live (from `76da0b7`) |
| Public terminal | https://tetherline.vercel.app |
| Public sandbox | https://tetherline-sandbox.onrender.com (`/health` public) |
| Current suite counts | Web **57/57** (13 files), Playwright **8/8** (4 specs), Rust 19/28/14, MCP unit 14, SDK 22, hosted smoke 17, attach 26, live auth 10, web build 9 routes |

The `76da0b7` commit changes only the README and web tests relative to the UI build `b191a74`.

## Historical execution evidence (original SHA)

The agent and rollback evidence below was captured **before** the UI commits. It remains attached to
its original build and is not reassigned to a later SHA:

| Field | Value |
|---|---|
| Repository during the LLM run | `6e0b254` |
| Runtime code | `d49c5ff` |
| Vercel deployment | `tetherline-cnro0hsy9-kaikidus717s-projects.vercel.app` — Ready |
| Render deployment | `dep-dc9hu4bm` — live |
| CI run | https://github.com/Kaikidus717/Tetherline/actions/runs/47416496184 — success |
| Web tests at that time | 43/43 |
| Playwright at that time | 2/2 |

The earlier “documentation-only” statement applied to `73a6677 → d49c5ff`. The seven UI commits
(`949bf81` … `b191a74`) changed runtime code, so that statement is not true for the current build.

## Independent external-agent run

- **Build:** runtime `d49c5ff` (pre-UI historical evidence; see “Historical execution evidence”).

- Harness: `mcp/tests/agent-demo.mjs` — a **separate MCP client process** over stdio, no mocks,
  no LLM. It reads the mandate and derives its own orders.
- Target: `https://tetherline.vercel.app/api/sandbox`
- Result: **16/16 checks passed**
- Raw tool-call recording: [`agent-demo/transcript.jsonl`](evidence/agent-demo/transcript.jsonl)
- Rendered report: [`agent-demo/report.md`](evidence/agent-demo/report.md)
- Machine summary: [`agent-demo/summary.json`](evidence/agent-demo/summary.json)

Key evidence from that run:

| Observation | Value |
|---|---|
| Mandate | 25 base lots/order, buy ≤ 100,500 ticks, sell ≥ 99,500 ticks, 100 orders |
| Compliant order | bid 5 @ 100,500 → committed, signature `4oQSFu4QiiKwgLhPxsC3CoFd1GTjDc71dyjRDbeGLYEoP6DiWJx4vWCbfvdqZwPNZRcAcASC1Lb58MPAwpB3TuoN` |
| Independent read | `ordersUsed` 0 → 1, position 0 → 5 |
| Prohibited order | bid 26 @ 100,500 → refused `SIZE actual=26 limit=25` |
| Refusal proof | trader/mandate bytes, position, margin, counters unchanged; `ordersUsed` 1 → 1 |
| Risk-breach order | bid 1 @ 100,500 → refused `MAINTENANCE_CAP actual=335000 limit=1` |
| Rollback proof | all six fields unchanged; `ordersUsed` 0 → 0; last slot 0 → 0 |
| Cleanup | both sessions closed; final health showed no active sessions |

The recorded session ids are closed and expire after the sandbox TTL (30 minutes); they are not
usable credentials. No service secret, header value or local path appears in the transcript.

## Real LLM agent run (NanoGPT · DeepSeek V4.1 Flash 1017)

- **Build:** repository `6e0b254`, runtime `d49c5ff` (pre-UI historical evidence).

- Harness: `mcp/tests/agent-llm-demo.mjs`
- Model: `deepseek/deepseek-v4.1-flash-1017` via `https://api.nano-gpt.com/api/v1`
  (OpenAI-compatible chat completions, native tool calling; the model chose every tool call).
- Setup: the owner created a default mandate and a risk-breach mandate, then handed both session
  ids to the agent. The agent never created or closed a session.
- Result: **18/18 checks passed** (2026-12-04, repository `6e0b254`, runtime code `d49c5ff`).
- Recording: [`agent-llm/transcript.jsonl`](evidence/agent-llm/transcript.jsonl)
  (every LLM request/response, tool call and independent API read; no key or header recorded).
- Rendered report: [`agent-llm/report.md`](evidence/agent-llm/report.md)
- Machine summary: [`agent-llm/summary.json`](evidence/agent-llm/summary.json)
- Not run in CI: the harness needs a user-supplied `NANOGPT_API_KEY`; reproduce it with
  `NANOGPT_API_KEY=... node mcp/tests/agent-llm-demo.mjs`. The transcript is the recorded evidence.

Verified evidence from the LLM run:

| Observation | Value |
|---|---|
| Compliant order chosen by the model | bid 5 @ 100,500 → committed, signature `pX63Nv6KPDM9ZNCNvnd8P6y5pzM6warfdeDQXWMDB57jsoi3knbPhHWm9iR3bCScAAEXQUdioDXA2WA7FEtrKJk` |
| Independent state | `ordersUsed` 0 → 1; position 0 → 5 |
| Prohibited order | bid 26 @ 100,500 → `SIZE actual=26 limit=25` |
| Risk-breach order | bid 1 @ 100,500 → `MAINTENANCE_CAP actual=335000 limit=1` |
| Log order | Phoenix invoke 8 → fill 11 → Hawkeye 21 → cap 25 → revert `0x178b` 28 |
| Rollback proof | all six fields unchanged for both refusals; breach counters 0 → 0 |
| Sessions | both closed by the owner after verification |

## Post-CPI proof (why "post-trade" is literal)

Captured at runtime `d49c5ff` (pre-UI historical evidence).

`docs/evidence/cpi-proof/risk-breach-response.json` preserves a live risk-breach response. Its
ordered logs show the venue CPI and fill **before** the Tetherline refusal:

```text
003 Hawkeye invoke [2]                      (pre-trade margin)
008 Phoenix Eternal: Place Market Order
011 Successfully added position to selected trader
020 Phoenix program success
021 Hawkeye invoke [2]                      (post-trade margin)
025 TETHERLINE_MAINTENANCE_CAP actual=335000 limit=1
028 TETHERLINE failed: custom program error: 0x178b   (6027 = MAINTENANCE_CAP)
```

The same response reports `traderBytesUnchanged`, `mandateBytesUnchanged`, `positionUnchanged`,
`marginUnchanged`, `mandateCountersUnchanged`, `ordersUsed 0 → 0`, `lastOrderSlot 0 → 0`.
`sandbox/tests/api.rs::risk_breach_order_rolls_back_atomically` now asserts this ordering and the
`0x178b` failure, so a future refactor cannot move the check before the CPI unnoticed.



## Historical hosted outputs (runtime d49c5ff)


| Suite | Result | Saved output |
|---|---|---|
| MCP smoke (hosted) | 17/17 | [`final-tests/mcp-smoke.txt`](evidence/final-tests/mcp-smoke.txt) |
| Frontend session → independent MCP attach | 26/26 | [`final-tests/mcp-attach.txt`](evidence/final-tests/mcp-attach.txt) |
| Playwright judge flow + mobile shell (hosted) | 2/2 | [`final-tests/playwright.txt`](evidence/final-tests/playwright.txt) |
| External agent demo (hosted) | 16/16 | [`agent-demo/report.md`](evidence/agent-demo/report.md) |

## Current local suite outputs (main 76da0b7 / UI b191a74)

| Suite | Result | Command |
|---|---|---|
| Sandbox unit | 19/19 | `cargo test -p tetherline-sandbox --lib` |
| Sandbox API | 28/28 | `cargo test -p tetherline-sandbox --test api -- --test-threads=1` |
| Real-venue matrix | 14/14 | `cargo test -p tetherline-litesvm --test backend -- --test-threads=1` |
| Web unit | 57/57 | `pnpm --dir web test` |
| Web build | 9 routes | `pnpm --dir web build` |
| Playwright | 8/8 | `pnpm --dir web exec playwright test` |
| SDK unit | 22/22 | `pnpm --dir ts test` |
| MCP unit | 14/14 | `pnpm --dir mcp test` |
| Live auth script | 10/10 | `bash tools/verify-auth.sh` |

## Current UI coverage (main 76da0b7 / UI b191a74)

- Web Vitest: **57/57** across 13 files, including the README↔fixture sync test and the 17/17 proof-strip test.
- Playwright: **8/8** across 4 specs (judge flow, mobile shell, Run demo/20 scenarios/replay/warm-up, 390/1440 screenshots).
- CI: [47498144054](https://github.com/Kaikidus717/Tetherline/actions/runs/47498144054) — success.


## Cold-start behavior (the failure this pass fixed)

Render's free tier spins down after 15 minutes without inbound traffic and takes about a minute to
wake (Render documentation). An MCP client enforces roughly 60 seconds per request, so a naive
adapter produces an opaque timeout that looks like a product failure.

Observed in production during this pass:

```text
... sandbox_warming (attempt 1), retrying in 15000ms:
The hosted sandbox is starting or unreachable. Retry sandbox_health in about 30 seconds.
PASS sandbox_health
```

After the fix, the adapter/proxy behavior is:

| Situation | Response |
|---|---|
| Cold host (readiness probe times out in 5 s) | `sandbox_warming`, `retryable: true`, `retryAfterMs: 30000`, returned in seconds |
| Transient 5xx/timeout on a safe GET | one bounded full-jitter retry (two attempts total) |
| Lost mutating response | `outcome_unknown`, no automatic retry; reconcile with the same `operationId` |
| Provenance invalid | `provenance_invalid`, not retryable; session creation refused |

Tests: `mcp/tests/sandbox-client.test.ts` (6 cases) and `web/tests/sandbox-read-retry.test.ts`
(4 cases). CI runs both.

## Recording note

There is no screen/video capture in this evidence pack. The agent workflow is recorded as the
complete machine-readable tool-call transcript (`transcript.jsonl`, one JSON object per call and
result) plus the rendered report. This is deliberate: it is auditable, diffable and does not hide
timing or payloads behind a video.

## Reproduction

```bash
# hosted tests (sandbox may be cold; the adapter handles it)
export TETHERLINE_SANDBOX_URL=https://tetherline.vercel.app/api/sandbox
node mcp/tests/agent-demo.mjs
node mcp/tests/sandbox-smoke.mjs
node mcp/tests/attach-e2e.mjs

# hosted UI flow
PLAYWRIGHT_BASE_URL=https://tetherline.vercel.app \
  pnpm --dir web exec playwright test

# local suites
cargo test -p tetherline-sandbox --lib
cargo test -p tetherline-sandbox --test api -- --test-threads=1
cargo test -p tetherline-litesvm --test backend -- --test-threads=1
pnpm --dir web test && pnpm --dir web build
pnpm --dir mcp test
```

