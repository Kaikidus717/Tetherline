# TETHERLINE

**Atomic, risk-bounded perpetuals execution for AI trading agents on Phoenix.**

> Give your agent a trading key, not your account. Its order only lands if it obeys your
> mandate and Phoenix + Hawkeye accept the resulting margin state. Otherwise the entire
> transaction — fill included — reverts.

Built for the Phoenix × World × Solflare hackathon (Dec 2–8, 2026). This repository contains the
on-chain Pinocchio program, Rust and TypeScript SDKs, a **sandbox-backed MCP adapter** for agents,
a real-venue LiteSVM test matrix, the judge-facing LiteSVM sandbox service, and the Next.js
execution-control terminal. The program is deployed on Solana devnet; every judge flow runs
against the local LiteSVM sandbox.

## Status at a glance

| | |
|---|---|
| **Devnet program** | [`D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf`](https://solscan.io/account/D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf?cluster=devnet) — deployed 2026-12-03, on-chain bytes hash-match the repo build |
| **Verifiable build** | `solana-verify 0.5.2` SBPF v3 rebuild matches the deployed program hash (`2b83c80a…`) |
| **Mainnet** | **Not deployed.** Phoenix is not available in the U.S.; any mainnet deployment must be hosted and run outside the U.S. |
| **Real-venue tests** | **14/14** LiteSVM tests against the deployed Phoenix Eternal + Hawkeye mainnet binaries |
| **Sandbox service** | **13/13** sandbox tests against the real Phoenix/Hawkeye/TETHERLINE SBFs; localhost-only, no keys, no RPC ([`docs/SANDBOX.md`](docs/SANDBOX.md)) |
| **Sandbox MCP adapter** | **Built and smoke-tested (14/14 checks)** — 13 tools covering the full lifecycle: session, limits, margin, position, simulate, execute, pause, resume, close, reset ([`mcp/src/sandbox`](mcp/src/sandbox)) |
| **RPC MCP server** | Built — real-chain read/simulate/place path for funded deployments ([`mcp/README.md`](mcp/README.md)) |
| **SDK / MCP tests** | **30/30** TypeScript tests (22 SDK + 8 MCP) |
| **Frontend tests** | **19** Vitest unit/component tests + a Playwright capture harness that drives the full desktop/mobile flow |
| **Live trading on devnet** | **No** — Phoenix Eternal and Hawkeye are not deployed on devnet, so no trader account, mandate or fill can exist there |
| **Judge terminal** | **Built** — five-route Next.js execution-control terminal against the real sandbox ([`web/README.md`](web/README.md)) |
| **Deployment targets** | Next.js on **Vercel free tier**, sandbox service on **Render free tier** (plan in §Deployment) |
| **Traction** | **Zero** outside users so far (honest count; no invented usage) |
| **Audit** | **Internal security/test audit only** (2026-12-03); no external audit. Use small amounts. |
## The problem

A Phoenix `position_authority` cannot withdraw collateral, but it can place any order. A buggy
bot, hallucinating LLM agent, or leaked key can still lose the account's collateral through
oversized orders, bad prices, or rapid churn. Off-chain risk checks go stale before the fill
and can be bypassed by a leaked key.

TETHERLINE delegates Phoenix `position_authority` to a program PDA (the **guard**) and makes
`guarded_order` the agent's only route to the venue. The owner keeps deposits, withdrawals,
delegation, pause, and close.

## Architecture

On-chain:

```text
Owner wallet (authority: deposits, withdrawals, DelegateTrader, pause, close)
  |  DelegateTrader -> position_authority = guard PDA
  v
Phoenix trader account  <--- Hawkeye ViewMargin / ViewMarginForAsset
  ^
  |  only the guard PDA can sign delegated market orders (invoke_signed)
TETHERLINE::guarded_order
  ^
  |  signs the outer instruction (no withdrawal rights)
Agent key (untrusted)
```

Full stack — two MCP paths, one observation surface:

```text
  MCP agent (BYO) --> mcp/ sandbox adapter (13 tools) --> sandbox HTTP (127.0.0.1:8787)
                                                                  |
  MCP agent (BYO) --> mcp/ RPC server (5 tools) --> Solana RPC    v
                                                (real-chain)  LiteSVM VM: real Phoenix
                                                              Eternal, Ember, Hawkeye,
                                                              TETHERLINE SBFs
                                                                  ^
                                                     web/ terminal (Next.js) reads
                                                     limits/margin/position and drives
                                                     /simulate and /place
```

- **`mcp/` (RPC server)** — the original adapter: reads and simulates against a real Solana
  cluster with an agent keypair. Needs a working Phoenix venue (mainnet outside the U.S.).
- **`mcp/` (sandbox adapter)** — the judge path: no keys, no RPC, no funds. It speaks to the
  local LiteSVM sandbox service and mirrors its HTTP surface one-to-one. This is the adapter
  that lets an external MCP-compatible agent drive TETHERLINE end-to-end.
- **`web/` terminal** — the observation surface. Start a session here, copy its session id from
  the status menu, attach the agent's MCP adapter to that same session, and watch the terminal
  as the agent's orders commit or roll back.

## Two MCP servers, one protocol

| | RPC server (`tetherline-mcp`) | Sandbox adapter (`tetherline-mcp-sandbox`) |
|---|---|---|
| Backend | Solana RPC + `@tetherline/sdk` | Local LiteSVM sandbox HTTP service |
| Keys/funds | Needs an agent keypair for simulate/place | **None** |
| Tools | `get_limits`, `get_margin`, `get_position`, `simulate_order`, `place_order` | 13 tools, full lifecycle (table below) |
| Trading gate | `TETHERLINE_ENABLE_TRADING=1`, simulates first | Simulation-only by construction; nothing leaves the VM |
| Venue requirement | Phoenix must exist on the cluster | None — real Phoenix binaries load locally |
## Judge flow: bring your own MCP agent

You do not need our frontend to drive TETHERLINE — you need a connection. The terminal is the
observation surface; your agent is the actor.

1. **Start the sandbox** (WSL): `tools/sandbox.sh` → `http://127.0.0.1:8787`.
2. **Start the terminal**: `corepack pnpm --dir web dev` → `http://127.0.0.1:3000`, click
   **Start simulation** (choose *Normal* or *Risk breach*).
3. **Copy the session id** from the header status menu (session row → copy icon).
4. **Connect your agent** to the sandbox adapter with that session id (config below). The agent
   calls `attach_session`, then `get_limits`, `simulate_order`, `execute_order`, etc.
5. **Watch the terminal**: every agent action hits the same session, so Limits / Execute /
   History reflect the agent's orders. The terminal refetches on window focus; click the window
   to pull the latest reading.

The adapter can also create its own session (`create_session`) if you prefer to watch from the
tool responses only.

### Connect (stdio, any MCP client)

Build once: `corepack pnpm --dir mcp build:sandbox` (or `tsc -p mcp/tsconfig.sandbox.json`).

Claude Desktop / Cursor / any MCP client config:

```json
{
  "mcpServers": {
    "tetherline-sandbox": {
      "command": "node",
      "args": ["/absolute/path/to/Tetherline/mcp/dist/sandbox/index.js"],
      "env": {
        "TETHERLINE_SANDBOX_URL": "http://127.0.0.1:8787",
        "TETHERLINE_SESSION_ID": "<paste the terminal session id>"
      }
    }
  }
}
```

Prefer HTTP? Start with `TETHERLINE_MCP_TRANSPORT=http MCP_PORT=3002` and point the client at
`http://127.0.0.1:3002/api/mcp` (Streamable HTTP).

| Env var | Default | Meaning |
|---|---|---|
| `TETHERLINE_SANDBOX_URL` | `http://127.0.0.1:8787` | Sandbox service base URL |
| `TETHERLINE_SESSION_ID` | unset | Attach to this session at startup (or use `attach_session`) |
| `TETHERLINE_PRESET` | `default` | Preset used by `create_session` (`default` \| `risk_breach`) |
| `TETHERLINE_SANDBOX_TIMEOUT_MS` | `30000` | Per-request timeout |
| `TETHERLINE_MCP_TRANSPORT` | `stdio` | `stdio` \| `http` |
| `MCP_PORT` / `MCP_HOST` / `MCP_PATH` | `3002` / `127.0.0.1` / `/api/mcp` | HTTP mode only |

Validate the whole path without an agent client:

```bash
corepack pnpm --dir mcp build:sandbox
node mcp/tests/sandbox-smoke.mjs   # 14 checks: create → limits → simulate → execute →
                                   # pause/resume → margin/position → reset → close
```

### Sandbox adapter tool reference

| Tool | Arguments | What it does |
|---|---|---|
| `sandbox_health` | — | Service version, artifact SHA-256 integrity, fixture provenance, capacity |
| `create_session` | `preset?` | Open a LiteSVM VM + mandate; becomes the active session |
| `attach_session` | `sessionId` | Attach to a session created in the terminal (validated via `/limits`) |
| `current_session` | — | Active session id + live mandate snapshot |
| `get_limits` | `sessionId?` | Full mandate: caps, corridor, allowance, floors, ceilings, flags, expiry |
| `get_margin` | `sessionId?` | Hawkeye reading: collateral, free, initial/maintenance, PnL, liquidatable |
| `get_position` | `sessionId?, assetId?` | Phoenix position: base lots, mark, entry, value, PnL, margins |
| `simulate_order` | `side, numBaseLots, priceInTicks, matchLimit?, minBaseLotsToFill?, lastValidSlot?, sessionId?` | Full path, read-only: accepted/refused, PRE + preview POST, refusal, logs |
| `execute_order` | same as simulate | Commit in the VM; refusal carries the six-field rollback proof |
| `pause_agent` / `resume_agent` | `sessionId?` | Mandate pause/resume |
| `close_session` | `sessionId?` | Close and discard the session |
| `reset_sandbox` | `sessionId?` | Rebuild the fixture (real reset endpoint) |

Every session-scoped tool accepts an explicit `sessionId` override. Errors are structured:
## Scenario guide (the demo script)

Fixture mandate: **max 25 base lots per order**, **buy ≤ 100,500 ticks**, **sell ≥ 99,500 ticks**,
100 orders, no cooldown, no exposure ceiling. Advanced fields stay at defaults (match limit 10,
min fill 1, last slot 0).

**10 orders that pass — Normal preset:** Buy 1@100,500 · Buy 5@100,000 · Buy 10@99,900 ·
Buy 25@100,500 · Buy 25@100,000 · Sell 1@99,500 · Sell 5@100,000 · Sell 10@100,100 ·
Sell 25@99,500 · Sell 25@100,000.

**10 orders that fail — Normal preset:** Buy 26@100,000 · Buy 50@100,500 · Sell 26@100,000 ·
Sell 100@99,500 (size cap) · Buy 5@100,501 · Buy 5@101,000 · Buy 1@120,000 (buy ceiling) ·
Sell 5@99,499 · Sell 5@95,000 · Sell 25@90,000 (sell floor).

**Risk breach preset:** every one of the 10 passing orders is refused at `MAINTENANCE_CAP`
(cap = 1 raw quote lot, actual ≈ 167,500) and rolls back atomically — verdict *"Rejected and
rolled back."* with all six proof fields unchanged.

## Safety statement

> TETHERLINE has no instruction that withdraws or sends funds to a caller-chosen address. The
> agent can trade only through the owner's limits. It can still lose money inside those limits
> through price moves, fees and bad fills. The limits cap what each order and session can do.

Never claim "cannot lose funds" or "cannot get liquidated." Limits apply when the order
executes; later price moves, funding, fees, a stale corridor, or direct owner trading can still
change the outcome.

## What is enforced on-chain

**Pre-CPI (zero venue state change on refusal):**

- agent signer equals `mandate.agent`; mandate not paused/expired
- trader account and orderbook equal the mandate; Phoenix/Hawkeye/log-authority/global-config
  program IDs match; spline collection is the derived Phoenix PDA
- `0 < size <= max_base_lots_per_order`
- `price > 0`; buys `<= max_buy_price_ticks`; sells `>= min_sell_price_ticks`
  (the allowed corridor is `[min_sell, max_buy]`)
- cooldown (`min_slots_between_orders`), lifetime order cap (`max_orders_total`)
- `min_base_lots_to_fill <= size`; `last_valid_slot` inside the mandate window

**POST (Hawkeye snapshot):**

- `POST.is_liquidatable == 0`, except a risk-reducing unwind when `PRE` was already liquidatable
- `max(0, PRE.collateral - POST.collateral) <= max_collateral_drop_quote_lots`
- free-collateral floor, collateral floor, maintenance-margin ceiling
- a state-limit breach is accepted only when `POST.maintenance < PRE.maintenance` and
  `POST.free_collateral >= PRE.free_collateral`; order limits and the drop rule still apply
- V5: matching-engine `num_base_lots_posted == 0 && num_quote_lots_posted == 0`
  (IOC orders must not rest)
- v3 position guardrails: max net exposure in base lots, anti-flip, reduce-only mode,
  and a passive `ReduceOnly` flag sent to Phoenix

## Devnet deployment

| Field | Value |
|---|---|
| Cluster | **devnet** |
| Program ID | `D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf` |
| ProgramData address | `4VnBo93js3fUwEznpeLMRnAem6GoaVepZPdGasoNJk2k` |
| Deploy transaction | [`3yvUtfQGLPFeNKW1fkfyJ2hk2j4oypMbTCgFrGNDCCS9dPy8cN8siZVwfzCXNLuKFioNUKRaGmKngzxu6gaLnooB`](https://solscan.io/tx/3yvUtfQGLPFeNKW1fkfyJ2hk2j4oypMbTCgFrGNDCCS9dPy8cN8siZVwfzCXNLuKFioNUKRaGmKngzxu6gaLnooB?cluster=devnet) |
| Deploy slot / time | `529004079` / `2026-12-03T03:08:29-08:00` (finalized) |
| Upgrade authority | `D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf` (`.keys/tetherline-keypair.json`, local, gitignored) |
| Program data length | `119,128` bytes |
| SHA-256 (local build = on-chain dump) | `2775913b70d0d56b91cb5686012410e67f3953cf893bc1c31430c38a537e7d1f` |

This is a **program deployment, not a venue deployment**. `solana program dump` of the on-chain
programdata hashes identically to the locally built `tetherline_program.so`. Phoenix Eternal
(`Etrn…`) and Hawkeye (`RiSe…`) return `AccountNotFound` on devnet, so no mandate can be opened
and no fill can happen there. Live margin/simulate/place flows require a mainnet deployment
(outside the U.S.), a local fork, or the LiteSVM harness. Full record:
[`docs/DEPLOYMENTS.md`](docs/DEPLOYMENTS.md).

### Verifiable build

`solana-verify 0.5.2` reports the same executable hash for the local artifact and the deployed
devnet program (`2b83c80ad7e2d2b1d08b8b35ff5b454d0f76b28a42ec9c21a24a24c73113d324`).
Reproduce with `solana-verify build --arch v3 --library-name tetherline_program` (the CLI
default `v0` produces a different artifact; the deployed program is SBPF v3). The OtterSec
repo attestation is not posted yet.

## What runs where

| Environment | Program | Phoenix / Hawkeye | What can be demonstrated |
|---|---|---|---|
| **LiteSVM (repo tests)** | local SBF build | deployed **mainnet** binaries loaded locally | 14-test real-venue matrix: fills, refusals, atomic rollback, delegation, close |
| **Sandbox service** | local SBF build | cached **mainnet** binaries loaded locally | HTTP judge path: session, `/simulate`, `/place`, rollback proof, pause/resume/close/reset — driven by the terminal **or the sandbox MCP adapter** |
| **Solana devnet** | deployed `D9Cd…` | **absent** (`AccountNotFound`) | program is live/executable; byte-for-byte build proof |
| **Solana mainnet** | **not deployed** | deployed | nothing yet; next step, outside the U.S. |

## Quick start (WSL)

Prerequisites: WSL2 Ubuntu, Rust stable, Solana CLI 4.3+ (`cargo-build-sbf` 4.4), Node 24 +
corepack for the TypeScript workspace.

```bash
cd /path/to/Tetherline

# Build the SBF artifact
CARGO_TARGET_DIR="$HOME/tetherline-sbf-target" \
  cargo build-sbf --manifest-path programs/tetherline/Cargo.toml

# 14 real-venue LiteSVM tests
export PHOENIX_MAINNET_BPF_PROGRAMS=1 RISE_SDK_LOCALNET_REQUIRE_PROGRAMS=1
export TETHERLINE_PROGRAM_SO="$HOME/tetherline-sbf-target/deploy/tetherline_program.so"
export CARGO_TARGET_DIR="$HOME/tetherline-host-target"
cargo test -p tetherline-litesvm --test backend -- --nocapture --test-threads=1

# 13 sandbox tests + run the judge-facing sandbox on 127.0.0.1:8787
tools/test-sandbox.sh
tools/sandbox.sh

# TypeScript SDK + MCP + web
corepack pnpm install
corepack pnpm check                                  # build + typecheck + TS tests + web tests

# Sandbox MCP adapter: build, then smoke-test the full lifecycle
corepack pnpm --dir mcp build:sandbox
node mcp/tests/sandbox-smoke.mjs                     # 14/14 checks against the live sandbox

# Terminal (sandbox must be running)
corepack pnpm --dir web dev                          # http://127.0.0.1:3000
corepack pnpm --dir web typecheck
corepack pnpm --dir web build
corepack pnpm --dir web test                         # 19 Vitest tests
```

## TypeScript SDK + MCP

- **`@tetherline/sdk`** ([`ts/README.md`](ts/README.md)): exact instruction builders, PDA/state
  decoding, `getLimits`, `readMargin`, `readPosition`, `simulateOrder`, `placeOrder`,
  `findLargestSafeSize`, provenance tags, and the structured `TETHERLINE_*` refusal decoder.
- **`@tetherline/mcp`** ([`mcp/README.md`](mcp/README.md)): two servers in one package —
  - `tetherline-mcp`: RPC-based, stdio or Streamable HTTP (`/api/mcp`), tools `get_limits`,
    `get_margin`, `get_position`, `simulate_order`, `place_order`; append-only JSONL audit;
    trading disabled by default (`TETHERLINE_ENABLE_TRADING=1` to enable, simulates first).
  - `tetherline-mcp-sandbox`: sandbox-backed, stdio or Streamable HTTP, 13 lifecycle tools
    (see the tool reference above), no keys and no RPC.

Live simulate/place calls through the RPC server require a working Phoenix venue: mainnet
(outside the U.S.) or a local fork. The sandbox adapter needs neither — it is the recommended
path for judges and agent builders.

## Mandate

Borsh-serialized, 250 bytes, `disc = sha2_const("account:tetherline_mandate")`, `version = 1`.

| Field | Meaning |
|---|---|
| `owner` | Wallet authority that owns the Phoenix trader account |
| `agent` | Untrusted signer allowed to call `guarded_order` |
| `trader_account` | Phoenix trader PDA: `["trader", owner, [portfolio_index, subaccount_index]]` |
| `orderbook` | Single guarded market; `asset_id` is read from its header at open |
| `paused`, `expires_at_slot` | Instant pause / inclusive last slot |
| `max_base_lots_per_order` | Per-order size cap (must be > 0) |
| `max_buy_price_ticks` | Buy ceiling; `min_sell_price_ticks` is the sell floor |
| `min_slots_between_orders` | Cooldown; `0` disables |
| `max_orders_total`, `orders_used`, `last_order_slot` | Session cap and counters |
| `min_free_collateral_quote_lots` | Free-collateral floor; `0` disables |
| `min_collateral_quote_lots` | Collateral floor (must be > 0) |
| `max_maintenance_margin_quote_lots` | Maintenance ceiling; `u64::MAX` disables |
| `max_collateral_drop_quote_lots` | Per-order `PRE - POST` collateral drop cap |
| `max_net_exposure_base_lots` | Absolute net position cap; `u64::MAX` disables |
| `reduce_only` | `1` = submit Phoenix `ReduceOnly` and reject exposure increases |
| `allow_flip` | `0` = reject single orders crossing long <-> short |
| `bump`, `guard_bump` | PDA bumps |

Minimums use `0` for disabled; maximums use `u64::MAX` for disabled.

## Instructions and account order

| Instruction | Accounts (in order) | Signer |
|---|---|---|
| `open_mandate` | owner (w,s), trader (r), orderbook (r), mandate (w), guard (w), system program | owner |
| `update_mandate` | owner (s), mandate (w) | owner |
| `guarded_order` | agent (s), mandate (w), guard (w), trader (w), Phoenix (r), log authority (r), global config (w), perp asset map (w), orderbook (w), spline (w), Hawkeye (r), global-trader-index arenas (w...), active-trader-buffer arenas (w...) | agent |
| `close_mandate` | owner (w,s), mandate (w), trader (w), Phoenix (r), log authority (r), global config (r) | owner |

`close_mandate` performs the Phoenix `DelegateTrader` back to the owner inside the same
instruction, then closes the mandate account and refunds rent. There is no window where the
guard remains position authority after the leash is gone.

## Rule logs and errors

Every refusal logs the exact numbers and returns a stable custom code:

```text
TETHERLINE_SIZE actual=26 limit=25
TETHERLINE_COLLATERAL_DROP actual=17588 limit=1
TETHERLINE_MAINTENANCE_CAP actual=1675000 limit=1
```

Successful fills log `TETHERLINE_OK side=… size=… price=… pre/post collateral, free, maintenance,
drop, orders_used, last_slot`. Codes live in `interface/src/error_codes.rs` (6000–6044);
`sdk/src/decode.rs` maps them to names and next-step suggestions, and parses the
`TETHERLINE_*` logs.

## V3 finding: collateral vs unrealized PnL

On the real venue, a 5-lot BTC fill produced `PRE.collateral = 10,000,000,000,000`,
`POST.collateral = 9,999,999,982,412` (**drop 17,588** — the taker fee),
`POST.unrealized_pnl = -250,000`, and `effective_collateral = collateral +
discounted_unrealized_pnl`.

## v3 feature status

**Implemented on-chain:** side-aware sizing, max net exposure, anti-flip, reduce-only mode and
unwind flow, mandatory non-liquidatable check, free/collateral floors, maintenance ceiling,
per-order collateral drop, risk-reducing exception, PRE/POST margin logging, price corridor,
match/min-fill pass-through, cooldown/session cap, pause/expiry, agent rotation, atomic close.

**Built off-chain:** the TypeScript SDK (`@tetherline/sdk`), the RPC MCP server and the
sandbox-backed MCP adapter (`@tetherline/mcp`), the LiteSVM sandbox service, and the five-route
Next.js terminal with charts (donut, bullet bars, floor bars, PRE/POST dumbbell, rollback proof
grid, enforcement diagram, session margin line chart).

**Deployed:** the program is live on devnet. **Not deployed to mainnet.**

## Verification gates (V1–V7)

| Gate | Result | Evidence |
|---|---|---|
| **V1** — Rise reference test | **PASS** | `market_orders.rs` unmodified against the real mainnet Phoenix/Hawkeye binaries (rise-public `930d600`) |
| **V2** — delegated PDA path | **PASS** | Guard PDA set via `DelegateTrader` fills through `PlaceMarketOrderDelegated` |
| **V3** — collateral semantics | **PASS / observed** | `collateral_quote_lots` excludes unrealized PnL; drop rule relabeled as fee/realized-loss limit |
| **V4** — atomic rollback | **PASS** | Breaching order leaves trader account bytes identical, `orders_used == 0`, `position_count == 0` |
| **V5** — no resting remainder | **PASS** | Program rejects any non-zero posted lots; IOC fills report zero |
| **V6** — compute / tx size | **PASS** | 108,394–122,334 CU measured; budget 200,000 (~1.6× max); no lookup tables |
| **V7** — jurisdiction/environment | **PASS (scope stated)** | Real-venue tests are LiteSVM-only; devnet has no Phoenix/Hawkeye; no mainnet deployment; Phoenix not available in the U.S. |

Detailed evidence: [`docs/GATES.md`](docs/GATES.md).

## Test matrix (all passing, real venue)

`cargo test -p tetherline-litesvm --test backend` runs 14 tests serially: delegated fill under
limits, wrong signer, owner-only mutation, size/corridor pre-CPI refusals, pause/expiry/cooldown/
order cap, V4 rollback, risk-reducing unwind, anti-flip + net exposure, close revokes guard,
wrong market/program accounts, direct Phoenix bypass, collateral drop rollback, agent rotation,
reduce-only mode. The pure rule layer adds 21 host tests (`tetherline-interface`).

TypeScript: **30 tests** (`corepack pnpm test`) — 22 SDK tests (exact Borsh vectors, account
order, mandate layout, PDA derivation, log/refusal decoding, max-safe-size) and 8 MCP tests.
Web: **19 Vitest tests**; the Playwright capture harness drives the full desktop and mobile
flow (start session → simulate → commit → risk-breach switch → refused → rollback verified →
all routes at 1440px and 390px with per-route overflow assertions).

## Limits to state

- **The devnet deployment cannot trade.** Phoenix Eternal and Hawkeye are not deployed on
  devnet; no mandate can be opened there. Devnet proves the program build/deploy.
- Limits apply **when the order executes**. Later price moves, funding, fees, or a stale
  corridor can still liquidate or lose money.
- The price corridor is fixed until the owner updates it.
- Reverted transactions still cost network fees. Keep little SOL in the agent wallet.
- The owner can always trade directly; TETHERLINE only constrains the delegated agent.
- The collateral-drop rule is a fee/realized-loss limit after V3.
## Deployment (free tier: Vercel + Render)

The public demo splits cleanly into two free-tier services. **Next step; not yet deployed.**

### Web terminal — Vercel (free tier)

- Project root: `web/` (Next.js 15 App Router). Framework preset: Next.js. No build overrides.
- Env: `SANDBOX_API_URL=https://<render-service>.onrender.com` — the Next route handler at
  `web/app/api/sandbox/[...path]` proxies every browser call server-side, so the sandbox URL is
  never exposed to the client and CORS stays closed.
- The terminal is fully static-renderable; all data loads client-side through the proxy.

### Sandbox service — Render (free tier, Docker)

- Dockerfile: build `tetherline-sandbox` with `cargo build --release` on the workspace, run
  `tetherline-sandbox` bound to `0.0.0.0:$PORT` (Render injects `PORT`; the binary reads
  `TETHERLINE_BIND`/port env — verify `SessionConfig::from_env` keys at deploy time).
- Artifacts: ship the four `.so` files (Phoenix Eternal, Ember, Hawkeye, TETHERLINE) inside the
  image with the expected SHA-256 manifest; `/health` reports per-artifact integrity.
- Free-tier caveats to state in the UI/docs: cold starts after idle, sessions live in memory
  (restart clears them), one instance (session capacity 8), and **no authentication** — the
  sandbox must stay behind the Next proxy or an authenticated reverse proxy with per-IP rate
  limiting. Never expose the sandbox origin directly on the public internet.
- Phoenix binaries are loaded locally from the image; the service never fetches from RPC and
  holds no keys.

### Agent connection in the hosted demo

Judges point their MCP client at the sandbox adapter locally (`TETHERLINE_SANDBOX_URL` →
`https://<render-service>…` once public, subject to the auth caveat above) or run the adapter
next to the sandbox. The terminal remains the observation surface.

## Upgrade authority

**Devnet program:** `D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf`. The devnet upgrade authority is
the same program keypair, stored locally at `.keys/tetherline-keypair.json` (gitignored). It is
**not revoked**. Before any mainnet deployment: move authority to a multisig or revoke it after
the final deploy. The program has no admin instruction and no instruction that can withdraw or
transfer user funds.

## Prior work and positioning

- Phoenix/Rise: `phoenix-rise` 0.14.0 CPI instructions and account orders, Hawkeye
  `ViewMargin`/`ViewMarginForAsset`, and `phoenix-rise-litesvm-test` 0.14.0 fixtures. No program
  IDs, instruction names, or account layouts were invented.
- This week: TETHERLINE program, Rust SDK/builders/decoder, pure rule tests, real-venue test
  matrix, devnet deployment, sandbox service, sandbox MCP adapter, terminal, and gate evidence.
- Do **not** claim "first". The Guardrail comparison from the spec has not been independently
  verified against its code yet.

## Traction

**Zero.** No outside builders or traders have used TETHERLINE. No live fills, no refusal
transactions, no signatures from outside users, and no testimonials. Everything in this
repository is our own test traffic. We will report real counts with signatures and label our own
traffic when there are any.

Next: invite 5–10 agent/bot builders to review the SDK and the sandbox MCP adapter with tiny
size once a venue-capable deployment exists, request a 15-minute Phoenix review of delegation
and margin semantics, and publish the raw counts.

## Status and next steps

**Done:** on-chain program, Rust SDK, TypeScript SDK, RPC MCP server, **sandbox-backed MCP
adapter (13 tools, 14/14 smoke checks)**, 14-test real-venue LiteSVM matrix, judge-facing sandbox
service with 13 passing sandbox tests, **five-route Next.js execution-control terminal with 19
Vitest tests and a full-flow Playwright capture harness**, 21 host rule tests, 30 TypeScript
tests, V1–V7 evidence, devnet deployment with a solana-verify SBPF v3 rebuild match.

**Next:**

1. **Deploy** — Vercel free tier (web) + Render free tier (sandbox), per §Deployment.
2. **Live venue mode** — a server-side live agent/owner flow on a non-U.S. mainnet deployment.
   Judges need no wallet for the sandbox path.
3. **Traction** — invite agent/bot builders to try the sandbox MCP adapter, publish raw counts.

Deferred: multi-collateral haircut UI, mark/oracle/funding telemetry, JSONL audit/replay beyond
committed snapshots, multi-market mandates, limit orders, liquidation distance, funding features.

## Repository layout

```text
interface/                 shared Mandate/args/rules/PDAs/tags (host + SBF)
programs/tetherline/       Pinocchio program
  src/state.rs             mandate load/store
  src/bounds.rs            re-export of pure rules
  src/error.rs             TETHERLINE_* logs + custom codes
  src/context.rs           account parsing and key/owner checks
  src/phoenix.rs           Hawkeye + Phoenix CPIs, return data
  src/open_mandate.rs  src/update_mandate.rs  src/guarded_order.rs  src/close_mandate.rs
  src/system.rs            minimal System CPI (prefund-safe create)
sdk/                       Rust instruction builders, PDAs, revert decoder
sandbox/                   Axum + LiteSVM judge-facing HTTP service (localhost, no keys)
web/                       Next.js 15 execution-control terminal (five routes, real sandbox API)
ts/                        @tetherline/sdk (client, builders, decoder, max-safe-size)
mcp/                       @tetherline/mcp
  src/                     RPC server (tools, handlers, audit)
  src/sandbox/             sandbox-backed adapter (13 tools) + entry point
  tests/sandbox-smoke.mjs  14-check lifecycle smoke test
tools/sandbox.sh           run the local sandbox (WSL)
tools/test-sandbox.sh      sandbox test suite
tests/tetherline-litesvm/  real Phoenix/Hawkeye LiteSVM harness + matrix
docs/GATES.md              V1–V7 evidence
docs/DEPLOYMENTS.md        devnet deployment record (IDs, signatures, hashes)
docs/LIVE-APP.md           live-app modes + judge access plan
docs/SANDBOX.md            sandbox provenance, API, security, validation results
```

## Implementation notes

- The v3 specification's runtime section requires a **Pinocchio** program, so TETHERLINE is
  Pinocchio (no Anchor). This also lets the program use the official `phoenix-rise` CPI helpers
  directly, which is why the deploy workflow uses `cargo-build-sbf` + `solana program deploy`
  rather than `anchor deploy`.
- `phoenix-rise 0.14.0` pins `pinocchio 0.9.3` and `solana-pubkey 4.x`; TETHERLINE uses those
  exact versions so its `AccountInfo` types match the venue CPI helpers.
- The system-program CPI is hand-encoded from the stable `solana-system-interface` ABI
  (Transfer/Allocate/Assign) because `pinocchio-system` currently tracks Pinocchio 0.12. This
  also enables prefund-safe PDA creation.

Built with WSL2 Ubuntu, Solana CLI 4.3.0 / `cargo-build-sbf` 4.4.0 (platform-tools 1.57),
`phoenix-rise` 0.14.0, LiteSVM 0.16.0, and the Rise LiteSVM fixture from
`Ellipsis-Labs/rise-public` commit `930d600`. TypeScript side: Node 24.13, pnpm 9.15.9,
TypeScript 5.9.3, `@ellipsis-labs/rise` 0.11.1, `@solana/web3.js` 1.99.0, and
`@modelcontextprotocol/sdk` 1.32.2. Terminal: Next.js 15.5.29, React 19.3, Tailwind 3.4,
Recharts 3.11.

The deployed devnet build hash is
`2775913b70d0d56b91cb5686012410e67f3953cf893bc1c31430c38a537e7d1f`; see
[`docs/DEPLOYMENTS.md`](docs/DEPLOYMENTS.md) for the full record.








