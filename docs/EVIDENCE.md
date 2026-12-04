# TETHERLINE evidence pack (2026-12-04)

This file preserves the exact artifacts a judge needs to reproduce or audit the claims in the
README. Nothing here is inferred: every result below was produced by a command in this repository
against the deployed stack or the committed pinned binaries.

## Identity of the tested build

| Field | Value |
|---|---|
| Runtime code commit | `d49c5ff` (`fix: friendly cold-start behavior for agents and the terminal`) |
| Branch | `main` (fast-forwarded from the reviewed feature branch; no force-push) |
| CI run for this SHA | https://github.com/Kaikidus717/Tetherline/actions/runs/47416496184 — **completed success** (rust, typescript, integration) |
| Earlier full pass | https://github.com/Kaikidus717/Tetherline/actions/runs/47406403789 — `73a6677`, success |
| Vercel deployment | `tetherline-cnro0hsy9-kaikidus717s-projects.vercel.app` — **Ready**, production |
| Public terminal | https://tetherline.vercel.app |
| Render deployment | `dep-dc9hu4bm` — **live** |
| Public sandbox | https://tetherline-sandbox.onrender.com (`/health` public) |
| Adapter | `mcp/dist/sandbox/index.js` (sandbox-backed MCP, 13 tools) |

A documentation-only commit made after the evidence runs changes this file and the README, not
runtime code; the deployed code remains the commit above.

## Independent external-agent run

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

## Hosted test outputs

| Suite | Result | Saved output |
|---|---|---|
| MCP smoke (hosted) | 17/17 | [`final-tests/mcp-smoke.txt`](evidence/final-tests/mcp-smoke.txt) |
| Frontend session → independent MCP attach | 26/26 | [`final-tests/mcp-attach.txt`](evidence/final-tests/mcp-attach.txt) |
| Playwright judge flow + mobile shell (hosted) | 2/2 | [`final-tests/playwright.txt`](evidence/final-tests/playwright.txt) |
| External agent demo (hosted) | 16/16 | [`agent-demo/report.md`](evidence/agent-demo/report.md) |

## Local suite outputs (same commit)

| Suite | Result | Command |
|---|---|---|
| Sandbox unit | 19/19 | `cargo test -p tetherline-sandbox --lib` |
| Sandbox API | 28/28 | `cargo test -p tetherline-sandbox --test api -- --test-threads=1` |
| Real-venue matrix | 14/14 | `cargo test -p tetherline-litesvm --test backend -- --test-threads=1` |
| Web unit | 43/43 | `pnpm --dir web test` |
| Web build | 8 routes | `pnpm --dir web build` |
| SDK unit | 22/22 | `pnpm --dir ts test` |
| MCP unit | 14/14 | `pnpm --dir mcp test` |
| Live auth script | 10/10 | `bash tools/verify-auth.sh` |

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

