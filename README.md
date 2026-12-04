# TETHERLINE

**Atomic, risk-bounded perpetuals execution for AI trading agents on Phoenix.**

> Give your agent a trading key, not your account. Its order only lands if it obeys your
> mandate and Phoenix + Hawkeye accept the resulting margin state. Otherwise the entire
> transaction — fill included — reverts.

## Live demo — no setup, no wallet

| | |
|---|---|
| **Terminal** | **https://tetherline.vercel.app** |
| **Sandbox API** | **https://tetherline-sandbox.onrender.com/health** — all four program artifacts hash-verified |
| **What you need** | A browser. No keys, no funds, no wallet. |

The sandbox runs the real Phoenix Eternal, Ember, Hawkeye and TETHERLINE SBF binaries inside a
cloud LiteSVM. Free tier: the first request after idle may take ~50 s to warm up.

Walk the demo in two minutes: open the terminal → **Start simulation** → Execute → **Simulate
order** → **Execute order** → switch the scenario to **Risk breach** → simulate + execute again
and watch the verdict read *"Rejected and rolled back."* with every proof field unchanged.

## Connect your agent (MCP)

TETHERLINE ships a sandbox-backed MCP adapter with **13 tools covering the full lifecycle** —
verified 14/14 end-to-end **through the hosted app**:

```json
{
  "mcpServers": {
    "tetherline-sandbox": {
      "command": "node",
      "args": ["/absolute/path/to/Tetherline/mcp/dist/sandbox/index.js"],
      "env": {
        "TETHERLINE_SANDBOX_URL": "https://tetherline.vercel.app/api/sandbox",
        "TETHERLINE_SANDBOX_TIMEOUT_MS": "55000",
        "TETHERLINE_SESSION_ID": "<session id copied from the terminal status menu>"
      }
    }
  }
}
```

1. Open the terminal and click **Start simulation**.
2. Copy the **session id** from the header status menu (copy icon).
3. Drop it into the config above. Your agent now drives the same session the terminal is
   watching — commits and atomic rollbacks appear live in Limits / Execute / History.

No session id? The agent can call `create_session` itself. Build the adapter once with
`corepack pnpm --dir mcp build:sandbox` (TypeScript, Node 20+).

### Adapter tools

`sandbox_health` · `create_session` · `attach_session` · `current_session` · `get_limits` ·
`get_margin` · `get_position` · `simulate_order` · `execute_order` · `pause_agent` ·
`resume_agent` · `close_session` · `reset_sandbox`

`execute_order` requires a stable `operationId` (8–128 characters) generated once per intended
order. Retries and reconciliations must reuse the same value: the sandbox stores the authoritative
result against it and replays it instead of committing a second order. Reusing an id with a
different payload returns `409 idempotency_conflict`. The adapter never mints a fresh id for a
retry of an existing intended order.

Every session tool accepts an optional `sessionId` override. Errors are structured:
`{ ok: false, error: { code, message } }`.

## What TETHERLINE is

Phoenix `position_authority` can place any order. A buggy bot, a hallucinating LLM agent, or a
leaked key can drain collateral through oversized orders, bad prices, or churn. TETHERLINE
delegates `position_authority` to a program PDA (the **guard**) and makes `guarded_order` the
agent's only route to the venue. The owner keeps deposits, withdrawals, pause and close.

```text
Owner wallet (deposits, withdrawals, DelegateTrader, pause, close)
  |  DelegateTrader -> position_authority = guard PDA
  v
Phoenix trader account  <--- Hawkeye ViewMargin / ViewMarginForAsset
  ^
  |  only the guard PDA signs delegated market orders (invoke_signed)
TETHERLINE::guarded_order  <-  agent key (untrusted)
```

Every order is checked against the owner's mandate **and** the post-trade Hawkeye margin state
at execution time — on-chain, not in a pre-flight script. Mandate checks cover size cap, price
corridor, cooldown, order allowance, reduce-only, anti-flip and net exposure; margin checks cover
liquidatability, free/collateral floors, maintenance ceiling and per-order collateral drop. Any
post-trade failure reverts the fill with the whole transaction — the mandate counters only
commit after every rule passes.

## Demo scenario

Fixture mandate: max **25 base lots** per order · buy ≤ **100,500** ticks · sell ≥ **99,500**
ticks · 100 orders · no cooldown.

- **10 that pass (Normal):** Buy 1@100,500 · Buy 5@100,000 · Buy 10@99,900 · Buy 25@100,500 ·
  Buy 25@100,000 · Sell 1@99,500 · Sell 5@100,000 · Sell 10@100,100 · Sell 25@99,500 ·
  Sell 25@100,000
- **10 that fail (Normal):** Buy 26@100,000 · Buy 50@100,500 · Sell 26@100,000 · Sell 100@99,500
  (size cap) · Buy 5@100,501 · Buy 5@101,000 · Buy 1@120,000 (buy ceiling) · Sell 5@99,499 ·
  Sell 5@95,000 · Sell 25@90,000 (sell floor)
## Verification

| Suite | Result |
|---|---|
| Real-venue LiteSVM matrix (Phoenix + Hawkeye binaries) | **14/14** |
| Sandbox API (real SBFs, auth, CORS, rate limits, idempotency) | **28/28** |
| **Hosted MCP adapter smoke (through the deployed stack)** | **17/17** |
| Frontend-session → independent MCP attach E2E | **26/26** |
| Web Vitest (readiness, proxy auth, operation ids) + Playwright E2E | **39/39**, **2/2** |

CI (`.github/workflows/ci.yml`) runs all of the above on every push to this branch and `main`:
formatting, pinned artifact hashes, sandbox unit/API suites, the 14-test real-venue matrix, web
typecheck/tests/build, SDK + MCP builds/tests, live bearer-auth checks, MCP smoke and
frontend-session attach E2E, and Playwright against a live sandbox. The pipeline completed green
for SHA `0923146` ([run 47397739957](https://github.com/Kaikidus717/Tetherline/actions/runs/47397739957)).
| SDK + RPC MCP TypeScript tests | **30/30** |
| Devnet deployment | verifiable SBPF v3 build, byte-for-byte hash match |

## How it is hosted

```text
Browser ──► tetherline.vercel.app (Next.js terminal)
                └─ /api/sandbox proxy (allowlisted routes, server-side)
                       └─► tetherline-sandbox.onrender.com (Docker, free tier)
                              └─ LiteSVM VM: Phoenix Eternal + Ember + Hawkeye + TETHERLINE
MCP agent ──► same proxy URL via the sandbox adapter (TETHERLINE_SANDBOX_URL)
```

The Vercel route handler forwards exactly the allowlisted sandbox routes plus the
`x-session-id` capability header; the sandbox origin is never called by the browser directly.
Render ships the four pinned `.so` artifacts inside the image and reports per-artifact integrity
on `/health`. Provenance is **fail-closed**: if any artifact is missing or mismatched, `/health`
reports `executionReady: false` and the sandbox refuses session creation (503) until every hash
verifies.

Free-tier realities: cold starts after idle (~50 s), sessions live in memory (a restart clears
them), one instance. The sandbox now requires a server-to-server bearer secret on every route
except `/health`: set `SANDBOX_AUTH_TOKEN` identically on Render and on Vercel (server-only, never
`NEXT_PUBLIC_*`). The proxy injects it; browsers never see it. Rate limits are per-process fixed
windows (6 session creates / 30 commits / 60 simulations / 10 resets per client per minute by
default) with structured `429` + `Retry-After`. CORS is an explicit allowlist
(`SANDBOX_ALLOWED_ORIGINS`) with no wildcard.

Commit safety: `POST /place` requires an `Idempotency-Key`. The frontend generates one operation
id per intended order, keeps it while the outcome is pending, and reconciles with it after a
timeout ("Outcome unknown — reconciling"). The sandbox stores the authoritative committed/rejected
result in a bounded per-session ledger, so a lost response cannot cause a duplicate order. The
ledger is in-memory and dies with the session; a restart is reported as an expired session, not
replayed.

Timeouts: browser 65 s per attempt (one jittered retry for safe GETs), Vercel function 120 s
(upstream 100 s), MCP adapter 5 s readiness + 20 s reads/45 s writes, Rust 120 s per setup/response.
Render free instances sleep after 15 minutes idle and wake in about a minute: the adapter returns
a structured `sandbox_warming` response (retry in 30 s) instead of hanging, and the UI keeps
mutating actions disabled until `/health` is ready. Writes are never retried automatically; an
unknown outcome is reconciled with its original operation id.

## Self-host (developers)

Prerequisites: Rust, Solana CLI (`cargo-build-sbf`), Node 24 + corepack. The first test run
downloads the Phoenix Eternal/Ember/Hawkeye mainnet binaries once and caches them locally.

```bash
git clone https://github.com/Kaikidus717/Tetherline.git && cd Tetherline

cargo build-sbf --manifest-path programs/tetherline/Cargo.toml
export TETHERLINE_PROGRAM_SO="$PWD/target/deploy/tetherline_program.so"
cargo test -p tetherline-litesvm --test backend -- --test-threads=1   # 14 real-venue tests

tools/test-sandbox.sh        # 28 sandbox API tests (incl. auth, CORS, rate limit, idempotency)
bash tools/verify-auth.sh    # live bearer-auth and public-bind refusal checks
tools/sandbox.sh             # run the sandbox service (binds loopback by default)

corepack pnpm install
corepack pnpm --dir mcp build:sandbox
node mcp/tests/sandbox-smoke.mjs                                      # 17/17 lifecycle checks
node mcp/tests/attach-e2e.mjs                                         # 26/26 attach/rollback checks
corepack pnpm --dir web dev                                           # terminal
```

Sandbox configuration: `SANDBOX_BIND` (defaults to loopback; a non-loopback bind requires
`SANDBOX_ALLOW_PUBLIC_BIND=1` and `SANDBOX_AUTH_TOKEN`), `SANDBOX_ALLOWED_ORIGINS`,
`SANDBOX_RATE_{CREATE,SIMULATE,PLACE,RESET}_PER_MIN`, `SANDBOX_IDEMPOTENCY_CAPACITY`,
`SANDBOX_MAX_SESSIONS`, `SANDBOX_SESSION_TTL_SECS`, `SANDBOX_MAX_{PLACES,SIMULATES,RESETS}`.
Artifact paths: `TETHERLINE_PROGRAM_SO` and `RISE_SDK_LOCALNET_{ETERNAL,EMBER,HAWKEYE}_SO`.

Deploy your own: the root `Dockerfile` builds the sandbox for Render (or any Docker host;
`render.yaml` is a Blueprint), and the terminal deploys to Vercel with `SANDBOX_API_URL` set to
your sandbox origin.

## Limits — stated plainly

- Limits apply when an order executes. Price moves, funding, fees, or a stale corridor can still
  lose money inside the limits. The owner can always trade directly.
- The devnet program deployment cannot trade: Phoenix and Hawkeye do not exist on devnet. The
  LiteSVM sandbox is the demo venue; a live venue requires a mainnet deployment hosted outside
  the U.S.
- Unaudited. Use small amounts. Claims in this README are limited to what the code and tests
  prove.

## Repository layout

```text
programs/tetherline/  Pinocchio program (guarded_order, open/update/close mandate)
interface/            shared rules, args, PDAs (host + SBF)
sdk/                  Rust builders + refusal decoder
sandbox/              Axum + LiteSVM judge service (+ pinned artifacts, Dockerfile at root)
web/                  Next.js terminal (Overview, Execute, Limits, History, System)
mcp/                  RPC MCP server + sandbox MCP adapter (13 tools)
ts/                   @tetherline/sdk (TypeScript)
tests/tetherline-litesvm/  real-venue LiteSVM matrix
docs/                 gates, deployments, sandbox details
```

