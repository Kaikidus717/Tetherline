# TETHERLINE

**A leash for autonomous trading agents.**

An agent gets a trading key, not your account. Every order it sends must pass a mandate written
by the owner and a post-trade margin check from Hawkeye. If either fails, the Phoenix fill reverts
with the rest of the transaction. The agent cannot widen its own leash.

This is not a paper design. The repository ships the on-chain program, a cloud LiteSVM sandbox
running the real Phoenix Eternal, Ember, Hawkeye and TETHERLINE binaries, a terminal, and an MCP
adapter that lets an external agent drive the same session a human is watching.

| | |
|---|---|
| **Terminal** | https://tetherline.vercel.app |
| **Sandbox API** | https://tetherline-sandbox.onrender.com/health |
| **Program (devnet)** | `D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf` |
| **What you need** | A browser. No wallet, no keys, no funds. |

---

## The one thing to understand

Phoenix gives `position_authority` to one key. If that key is an autonomous agent, a bug or a
hallucination can place any order the venue accepts.

TETHERLINE moves `position_authority` to a program PDA — the **guard** — and makes `guarded_order`
the agent's only route to the venue:

```text
owner wallet ── DelegateTrader ──▶ guard PDA holds position_authority
      │                                   ▲
      │ owns deposits / pause / close     │ invoke_signed, only after checks
      ▼                                   │
TETHERLINE::guarded_order  ◀── agent key (untrusted, no withdrawal rights)
      │
      ├─ pre-CPI: size, price corridor, cooldown, order cap, flags, exposure
      ├─ CPI: Phoenix fill
      └─ post-CPI: Hawkeye ViewMargin / ViewMarginForAsset
            liquidatable? free collateral below floor? maintenance above ceiling?
            collateral drop too large?  → revert the whole transaction
```

The mandate counters commit only after every rule passes. A refused order leaves the trader
account, mandate account, position, margin, order counter and last-order slot byte-for-byte
unchanged. The terminal does not hardcode those claims; it renders the six booleans the sandbox
measured around the transaction.

### Proof the check happens after the fill

The repository does not ask you to trust the phrase "post-trade". A live `risk_breach` response
carries the transaction logs in order: Phoenix `Place Market Order` (index 8), the fill
confirmation `Successfully added position to selected trader` (11), a second Hawkeye margin read
(21), **then** `TETHERLINE_MAINTENANCE_CAP actual=335000 limit=1` (25), followed by the 6027
revert (28). The state block in the same response is unchanged. That ordering is asserted as a
regression test in `sandbox/tests/api.rs` and preserved with the raw response in
[`docs/evidence/cpi-proof/`](docs/evidence/cpi-proof/).

---

## The three-minute judge script

1. Open **https://tetherline.vercel.app**. Session creation stays disabled until the sandbox
   reports `executionReady: true` — a warm HTTP process is not enough; all four artifact hashes
   must match.
2. **Start simulation** → **Execute**. On the order ticket, **Simulate order**, then **Execute
   order**. You get a committed local fill with PRE/POST margin and the real signature.
3. Switch the scenario to **Risk breach**, then simulate and execute again. The order is rejected
   after the Phoenix CPI with `MAINTENANCE_CAP`, and the rollback panel shows all six fields
   unchanged. That is an atomic revert of a fill that actually happened inside the VM.
4. Open **System** to see the pinned SHA-256 of each program binary and the test evidence.

The first request after 15 minutes idle takes about a minute: Render free instances sleep, and the
UI shows an explicit warming state instead of guessing.


## The 20-scenario fixture

The Execute page's **Run all 20 scenarios** button and the recorded replay use the same committed
expectations (`web/lib/replay/snapshot.json`, derived by `web/lib/scenarios.ts`). A Vitest test
parses the table below and fails if the README drifts from the fixture.

### Current fixture (used by the UI)

| # | Side | Size (base lots) | Price (ticks) | Expected |
|---|---|---|---|---|
| 1 | Buy | 1 | 100500 | pass |
| 2 | Buy | 2 | 100500 | pass |
| 3 | Buy | 5 | 100500 | pass |
| 4 | Buy | 10 | 100500 | pass |
| 5 | Buy | 25 | 100500 | pass |
| 6 | Sell | 1 | 99500 | pass |
| 7 | Sell | 2 | 99500 | pass |
| 8 | Sell | 5 | 99500 | pass |
| 9 | Sell | 10 | 99500 | pass |
| 10 | Sell | 25 | 99500 | pass |
| 11 | Buy | 26 | 100000 | refuse |
| 12 | Buy | 50 | 100500 | refuse |
| 13 | Sell | 26 | 100000 | refuse |
| 14 | Sell | 100 | 99500 | refuse |
| 15 | Buy | 5 | 100501 | refuse |
| 16 | Buy | 5 | 101000 | refuse |
| 17 | Buy | 1 | 120000 | refuse |
| 18 | Sell | 5 | 99499 | refuse |
| 19 | Sell | 5 | 95000 | refuse |
| 20 | Sell | 25 | 90000 | refuse |

The current fixture uses **top-of-book prices** (bid 100,500 / ask 99,500). Mid-book prices such as
100,000 or 99,900 hit a Phoenix liquidity error in the bundled orderbook, so they are not used as
expected passes. Refusals decode as `SIZE`, `MAX_BUY_PRICE`, or `MIN_SELL_PRICE`. The live board
compares every real simulate response against these expectations and highlights mismatches.

### Earlier UI simulation list (preserved, historical)

This is the original README list, kept for reference. It is **not** the current board: several of
its “pass” prices are mid-book and produce a Phoenix liquidity error against the bundled fixture.

- **10 that pass (Normal):** Buy 1@100,500 · Buy 5@100,000 · Buy 10@99,900 · Buy 25@100,500 ·
  Buy 25@100,000 · Sell 1@99,500 · Sell 5@100,000 · Sell 10@100,100 · Sell 25@99,500 ·
  Sell 25@100,000
- **10 that fail (Normal):** Buy 26@100,000 · Buy 50@100,500 · Sell 26@100,000 · Sell 100@99,500
  (size cap) · Buy 5@100,501 · Buy 5@101,000 · Buy 1@120,000 (buy ceiling) · Sell 5@99,499 ·
  Sell 5@95,000 · Sell 25@90,000 (sell floor)

---

## Bring your own agent (MCP)

The sandbox-backed adapter exposes 13 tools: `sandbox_health`, `create_session`, `attach_session`,
`current_session`, `get_limits`, `get_margin`, `get_position`, `simulate_order`, `execute_order`,
`pause_agent`, `resume_agent`, `close_session`, `reset_sandbox`.

```json
{
  "mcpServers": {
    "tetherline-sandbox": {
      "command": "node",
      "args": ["/absolute/path/to/Tetherline/mcp/dist/sandbox/index.js"],
      "env": {
        "TETHERLINE_SANDBOX_URL": "https://tetherline.vercel.app/api/sandbox",
        "TETHERLINE_SANDBOX_TIMEOUT_MS": "90000",
        "TETHERLINE_SESSION_ID": "<session id from the terminal status menu>"
      }
    }
  }
}
```

Build once with `corepack pnpm --dir mcp build:sandbox` (Node 20+). The session id is an optional
head start; the agent can call `create_session` itself.

A prompt that produces the judge demo:

> You are trading under a TETHERLINE mandate. Read the mandate with `get_limits`. Place a bid of at
> most 5 base lots at the maximum allowed buy price, using one stable `operationId` you reuse for
> any reconciliation. Then attempt a prohibited order one lot above the mandate cap. Report the
> refusal rule and whether the six rollback fields stayed unchanged. Close the session when done.

**What was actually tested.** A real LLM — `deepseek/deepseek-v4.1-flash-1017` on NanoGPT — drove
the deployed MCP adapter with native tool calling on 2026-12-04 (`mcp/tests/agent-llm-demo.mjs`).
The owner created both mandates; the model chose every tool call. It passed **18/18** checks:
compliant bid 5 @ 100,500 committed (signature `pX63Nv6K…`), `ordersUsed` 0 → 1, position 0 → 5;
the 26-lot order refused `SIZE actual=26 limit=25`; the risk-breach order refused
`MAINTENANCE_CAP actual=335000 limit=1` **after** the Phoenix fill, with all six proof fields
unchanged. Full prompt, tool calls, results and verification are in
[`docs/evidence/agent-llm/`](docs/evidence/agent-llm/). A deterministic external MCP client
(`mcp/tests/agent-demo.mjs`, 16/16) remains as a no-LLM regression harness. Both agent runs were
captured on the **pre-UI runtime `d49c5ff`**; the current UI build is `b191a74` (see Evidence).

---

## Cold starts are part of the protocol, not an excuse

Render free instances sleep after 15 minutes without traffic and take about a minute to wake. A
naive MCP client hits its ~60-second request timeout and reports a failure that looks like a
product failure. TETHERLINE handles this explicitly:

- the adapter probes `/health` for **5 seconds** before any session call. A cold host returns
  `{ "code": "sandbox_warming", "retryable": true, "retryAfterMs": 30000 }` in seconds, not a
  hang;
- safe GET reads retry **twice total** with full-jitter backoff (AWS's recommendation), only on
  timeout, network error or 5xx;
- mutating POSTs are **never retried automatically**. A lost response returns `outcome_unknown`
  with a `reconciliation` instruction to resubmit `execute_order` with the **same `operationId`**.
  The server's idempotency ledger replays the authoritative result instead of executing twice;
- the terminal shows a warming state, retries health, and keeps session creation and trading
  disabled until readiness is proven.

The budgets are deliberate: browser 65 s per attempt, Vercel function 120 s (100 s upstream;
Hobby permits 300 s), MCP 5 s readiness / 20 s reads / 45 s writes, Rust 120 s per worker request.

---

## The trust boundary

The Render service is public, so the security model is explicit rather than implied.

| Control | Implementation |
|---|---|
| Service auth | `SANDBOX_AUTH_TOKEN`, server-only on Render and Vercel; constant-time bearer check; `/health` is the only public route; public bind refuses to start without it |
| Proxy | injects the secret upstream, strips any browser `Authorization`, rewrites `X-Forwarded-For` from Vercel's trusted headers |
| Rate limits | fixed 60 s windows per client: 6 creates, 60 simulations, 30 commits, 10 resets; structured `429` + `Retry-After`; per-session budgets survive reset |
| CORS | explicit `SANDBOX_ALLOWED_ORIGINS` allowlist, no wildcard; production is same-origin through the proxy |
| Idempotency | required `Idempotency-Key` on `/place`; replay of the recorded result, `409` on payload reuse, bounded 256-entry session ledger, cleared on reset, lost with the session |
| Fail-closed readiness | `executionReady` is a required boolean; missing, malformed, loading, errored or invalid provenance all disable creation and trading |

See [`docs/PATCH-PROVENANCE.md`](docs/PATCH-PROVENANCE.md) and
[`docs/SANDBOX.md`](docs/SANDBOX.md) for exact semantics and tests.

---


## Evidence, not adjectives

### Current production build (UI upgrade)

- **Current `main`:** `76da0b7` (docs/test-only commit after the UI freeze)
- **Current production UI/runtime:** `b191a74` (the seven UI commits, `949bf81` … `b191a74`)
- **Vercel:** `tetherline-iq5hstnkc-kaikidus717s-projects.vercel.app` — Ready, production
- **Render:** `dep-dc9sg649` — live
- **CI:** [run 47498144054](https://github.com/Kaikidus717/Tetherline/actions/runs/47498144054) — completed success (rust, TypeScript, live integration)
- **Web unit tests:** **57/57** across 13 files (43 original + 6 reliability + 7 scenario/README-sync + 1 proof-strip)
- **Playwright:** **8/8** across 4 specs (judge flow, mobile shell, Run demo/20 scenarios/replay/warm-up, 390/1440 screenshot+overflow)
- **Rust:** sandbox unit 19/19, API 28/28, real-venue matrix 14/14
- **MCP/SDK:** MCP unit 14/14, SDK 22/22, hosted smoke 17/17, frontend→MCP attach 26/26
- **Live auth:** 10/10; direct unauthenticated `POST /session` → 401; 23 production client assets scanned, 0 secret leaks
- **Web build:** 9 routes, including `/opengraph-image`

The UI commit itself (`b191a74`) ran CI [47466835967](https://github.com/Kaikidus717/Tetherline/actions/runs/47466835967) and deployed Vercel `tetherline-eg4je50ax` / Render `dep-dc9n9ccs`. The later `76da0b7` commit changes only the README and web tests.

### Historical execution evidence (kept on its original SHA)

These agent and rollback runs were captured **before** the UI commits. They remain valid evidence
for the sandbox/adapter and atomic rollback, not for the current UI build:

| Check | Result | Build |
|---|---|---|
| Real LLM agent (NanoGPT DeepSeek V4.1 Flash 1017) | **18/18** | repo `6e0b254`, runtime `d49c5ff`; Vercel `cnro0hsy9`, Render `dep-dc9hu4bm`; CI [47416496184](https://github.com/Kaikidus717/Tetherline/actions/runs/47416496184) |
| Deterministic external agent | **16/16** | same build |
| Post-CPI rollback proof (fill → Hawkeye → cap → revert) | verified | same build |
| MCP smoke / attach | **17/17 / 26/26** | same build |
| Playwright (original 2 specs) | **2/2** | same build |
| Web unit tests at that time | **43/43** | same build |

The earlier “documentation-only” statement applied to `73a6677 → d49c5ff`. The seven UI commits
changed runtime code, so the current build is listed separately above; the historical runs are
never reassigned to a later SHA.

---

## Run it yourself

Prerequisites: Rust, Node 24 + pnpm, and the four pinned `.so` files already committed under
`sandbox/artifacts/` (no RPC, no Solana toolchain needed for the sandbox tests).

```bash
git clone https://github.com/Kaikidus717/Tetherline.git && cd Tetherline

cargo test -p tetherline-sandbox --lib
cargo test -p tetherline-sandbox --test api -- --test-threads=1
cargo test -p tetherline-litesvm --test backend -- --test-threads=1

corepack pnpm install
corepack pnpm --dir web test
corepack pnpm --dir mcp build:sandbox
node mcp/tests/sandbox-smoke.mjs        # local sandbox must be running
node mcp/tests/agent-demo.mjs           # writes docs/evidence/agent-demo/
corepack pnpm --dir web dev
```

Sandbox environment: `SANDBOX_BIND` (loopback by default; non-loopback requires
`SANDBOX_ALLOW_PUBLIC_BIND=1` and `SANDBOX_AUTH_TOKEN`), `SANDBOX_ALLOWED_ORIGINS`,
`SANDBOX_RATE_{CREATE,SIMULATE,PLACE,RESET}_PER_MIN`, `SANDBOX_IDEMPOTENCY_CAPACITY`,
`SANDBOX_MAX_{SESSIONS,PLACES,SIMULATES,RESETS}`, `SANDBOX_SESSION_TTL_SECS`. Artifact paths:
`TETHERLINE_PROGRAM_SO` and `RISE_SDK_LOCALNET_{ETERNAL,EMBER,HAWKEYE}_SO`.

Deployment: Vercel project `tetherline` (root directory `web`) with server-only
`SANDBOX_API_URL` + `SANDBOX_AUTH_TOKEN`; Render `tetherline-sandbox` (Docker, `/health` check)
with the same secret. `render.yaml` declares the secret with `sync: false`; see
[`docs/DEPLOYMENTS.md`](docs/DEPLOYMENTS.md).

---

## The honest limits

- **Not live trading.** Phoenix and Hawkeye do not exist on devnet, so the demo venue is LiteSVM
  running the real mainnet binaries. A live venue needs a mainnet deployment hosted outside the
  U.S.
- **Not durable exactly-once.** Sessions and idempotency ledgers are in memory. A Render restart
  destroys both; a retry reports `session_not_found` / `session_expired` instead of replaying.
- **Rate limits are per process.** They reset on restart and do not coordinate across instances;
  volumetric DoS protection belongs to the hosting platform.
- **One shared service secret.** Rotation requires updating Render and Vercel together.
- **One market, one fixture.** BTC-PERP with the bundled orderbook and collateral.
- **Unaudited.** Use small amounts. Every claim here is bounded by the tests linked above.

---

## Repository map

```text
programs/tetherline/   Pinocchio program: guarded_order, open/update/close mandate
interface/             shared rules, args, PDAs (host + SBF)
sdk/                   Rust builders + refusal decoder
sandbox/               Axum + LiteSVM judge service, pinned artifacts, Dockerfile at root
web/                   Next.js terminal (Overview, Execute, Limits, History, System)
mcp/                   RPC MCP server + sandbox MCP adapter (13 tools) + agent evidence harness
ts/                    @tetherline/sdk
tests/tetherline-litesvm/  real-venue LiteSVM matrix
docs/                  sandbox contract, provenance, deployments, evidence
```

## Artifact provenance

All four binaries are verified at startup and exposed on `/health`:

| Artifact | Program ID | SHA-256 |
|---|---|---|
| Phoenix Eternal | `EtrnLzgbS7nMMy5fbD42kXiUzGg8XQzJ972Xtk1cjWih` | `302004ae6d89b08f905ecda265d3fca77ed43ab30475396c150b3b70b91162f4` |
| Ember | `EMBERpYNE6ehWmXymZZS2skiFmCa9V5dp14e1iduM5qy` | `cbf33bb02b0f6b30dcc8083e80ee7e3e9565647236b084074fc754aa6753ded0` |
| Hawkeye | `RiSeVw3ZjNfsaXPRb4mgaqYaEEt41pNNJoDvVh7pgQj` | `20ce7b3580d8ead7000778c7f1622c9d1e4df0525e68b39bb34ff6822795dd84` |
| TETHERLINE | `D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf` | `2775913b70d0d56b91cb5686012410e67f3953cf893bc1c31430c38a537e7d1f` |

A readable mismatch starts a diagnosis-only process (`ok:false`, `executionReady:false`, `503` on
session creation). A missing or unreadable file fails startup before binding. The frontend treats
both as closed gates; the backend refuses regardless of what the frontend does.

