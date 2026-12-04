# TETHERLINE

**Atomic, risk-bounded perpetuals execution for AI trading agents on Phoenix.**

> Give your agent a trading key, not your account. Its order only lands if it obeys your
> mandate and Phoenix + Hawkeye accept the resulting margin state. Otherwise the entire
> transaction — fill included — reverts.

Phoenix `position_authority` can place any order. A buggy bot, a hallucinating LLM agent, or a
leaked key can drain collateral through oversized orders, bad prices, or churn. TETHERLINE
delegates `position_authority` to a program PDA (the **guard**) and makes `guarded_order` the
agent's only route to the venue. The owner keeps deposits, withdrawals, pause and close. Every
order is checked against the owner's mandate *and* the post-trade Hawkeye margin state at
execution time — on-chain, not in a pre-flight script.

## Status

| | |
|---|---|
| **Live demo** | Terminal: [tetherline-kaikidus717s-projects.vercel.app](https://tetherline-kaikidus717s-projects.vercel.app) · Sandbox: [tetherline-sandbox.onrender.com/health](https://tetherline-sandbox.onrender.com/health) (free tier — first load may cold-start ~50s) |
| **Program** | Deployed on Solana **devnet** — [`D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf`](https://solscan.io/account/D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf?cluster=devnet); SBPF v3 rebuild hash-matches the deployed bytes |
| **Mainnet** | Not deployed. Phoenix is unavailable in the U.S.; any mainnet deployment must run outside it |
| **Tests** | 14/14 real-venue LiteSVM · 13/13 sandbox API · 19/19 web Vitest · 30/30 SDK+MCP |
| **Judge demo** | Local LiteSVM sandbox + Next.js terminal + **sandbox MCP adapter** (13 tools, 14/14 smoke checks) — no keys, no RPC, no funds |
| **Honesty** | Unaudited, zero outside users. Claims only what the code and tests prove |

## Architecture

```text
Owner wallet (deposits, withdrawals, DelegateTrader, pause, close)
  |  DelegateTrader -> position_authority = guard PDA
  v
Phoenix trader account  <--- Hawkeye ViewMargin / ViewMarginForAsset
  ^
  |  only the guard PDA signs delegated market orders (invoke_signed)
TETHERLINE::guarded_order  <-  agent key (untrusted)
```

`guarded_order` checks the mandate (size cap, price corridor, cooldown, order allowance,
reduce-only, anti-flip, exposure), snapshots Hawkeye margin **before** the fill, executes the
Phoenix CPI as the guard, snapshots margin **after**, and only then commits counters. Any POST
failure reverts the fill with the whole transaction.

Judge stack — two MCP paths, one observation surface:

```text
MCP agent (BYO) --> sandbox MCP adapter --> sandbox HTTP (:8787) --> LiteSVM VM
MCP agent (BYO) --> RPC MCP server     --> Solana RPC                (real Phoenix/Hawkeye/
                                                                      TETHERLINE binaries)
web/ terminal  <---- reads limits/margin/position, drives /simulate and /place
```

## Two MCP servers

| | RPC server (`tetherline-mcp`) | Sandbox adapter (`tetherline-mcp-sandbox`) |
|---|---|---|
| Backend | Solana RPC + `@tetherline/sdk` | Local LiteSVM sandbox |
| Keys / funds | Needs an agent keypair | **None** |
| Tools | 5 (limits, margin, position, simulate, place) | 13 (full lifecycle) |
| Use | Funded deployments, real venue | **Judges, local demos, agent integration tests** |

## Judge flow: bring your own MCP agent

The terminal is the observation surface; your agent is the actor.

1. Start the sandbox: `tools/sandbox.sh` → `http://127.0.0.1:8787`
2. Start the terminal: `corepack pnpm --dir web dev` → `http://127.0.0.1:3000` → **Start simulation**
3. Copy the **session id** from the header status menu
4. Connect your MCP client to the adapter with that session id:

```json
{
  "mcpServers": {
    "tetherline-sandbox": {
      "command": "node",
      "args": ["/absolute/path/to/Tetherline/mcp/dist/sandbox/index.js"],
      "env": {
        "TETHERLINE_SANDBOX_URL": "http://127.0.0.1:8787",
        "TETHERLINE_SESSION_ID": "<session id from the terminal>"
      }
    }
  }
}
```

5. Watch the terminal as your agent calls `get_limits`, `simulate_order`, `execute_order` — commits
   and atomic rollbacks appear in Limits / Execute / History (refetch on window focus).

### Sandbox adapter tools

`sandbox_health` · `create_session` · `attach_session` · `current_session` · `get_limits` ·
`get_margin` · `get_position` · `simulate_order` · `execute_order` · `pause_agent` ·
`resume_agent` · `close_session` · `reset_sandbox`

Every session tool accepts an optional `sessionId` override. Errors are structured:
`{ ok: false, error: { code, message } }`.

## Demo scenario

Fixture mandate: max **25 base lots** per order · buy ≤ **100,500** ticks · sell ≥ **99,500** ticks
· 100 orders · no cooldown.

- **10 that pass (Normal preset):** Buy 1@100,500 · Buy 5@100,000 · Buy 10@99,900 · Buy 25@100,500 ·
  Buy 25@100,000 · Sell 1@99,500 · Sell 5@100,000 · Sell 10@100,100 · Sell 25@99,500 · Sell 25@100,000
- **10 that fail (Normal preset):** Buy 26@100,000 · Buy 50@100,500 · Sell 26@100,000 · Sell 100@99,500
  (size cap) · Buy 5@100,501 · Buy 5@101,000 · Buy 1@120,000 (buy ceiling) · Sell 5@99,499 ·
  Sell 5@95,000 · Sell 25@90,000 (sell floor)
## Quick start (Linux / macOS)

Prerequisites: Rust, Solana CLI (`cargo-build-sbf`), Node 24 + corepack. The first test run
downloads the Phoenix Eternal/Ember/Hawkeye mainnet binaries once and caches them locally.

```bash
git clone https://github.com/Kaikidus717/Tetherline.git && cd Tetherline

# Build the program and run the real-venue suite (14 tests)
cargo build-sbf --manifest-path programs/tetherline/Cargo.toml
export TETHERLINE_PROGRAM_SO="$PWD/target/deploy/tetherline_program.so"
cargo test -p tetherline-litesvm --test backend -- --test-threads=1

# Sandbox API tests (13) + run the judge sandbox on :8787
tools/test-sandbox.sh
tools/sandbox.sh

# TypeScript SDK + MCP + terminal
corepack pnpm install
corepack pnpm --dir mcp build:sandbox
node mcp/tests/sandbox-smoke.mjs          # 14/14 lifecycle checks
corepack pnpm --dir web dev               # terminal on http://127.0.0.1:3000
```

No devnet or mainnet transactions are sent by the tests; everything runs in LiteSVM against the
real protocol binaries.

## Deployment (free tier)

**Terminal → Vercel.** The proxy at `web/app/api/sandbox/[...path]` forwards allowlisted routes
server-side via `SANDBOX_API_URL`.

```bash
npm i -g vercel && vercel login
cd web
vercel link --yes
vercel env add SANDBOX_API_URL production   # https://<render-service>.onrender.com
vercel deploy --prod
```

**Sandbox → Render (Docker).** The root `Dockerfile` builds the service and ships the four pinned
`.so` artifacts (hashes verified on `/health`); `render.yaml` is a Blueprint with health check
`/health`.

```bash
winget install render.cli        # macOS: brew install render
render login                     # CI: export RENDER_API_KEY=rnd_...
render services --output json    # find the tetherline-sandbox service id
render deploys create <service-id> --confirm
```

Free-tier notes: cold starts after idle, sessions live in memory (restart clears them), and the
sandbox has no auth of its own — keep it behind the Next proxy or an authenticated gateway.

## Verification

| Suite | Result |
|---|---|
| Real-venue LiteSVM (Phoenix + Hawkeye binaries) | **14/14** |
| Sandbox API (real SBFs, sessions, rollback) | **13/13** |
| Web Vitest + Playwright capture (desktop + 390px, per-route overflow) | **19/19**, 15 screenshots clean |
| SDK + RPC MCP TypeScript tests | **30/30** |
| Sandbox MCP adapter smoke (live lifecycle) | **14/14** |
| Devnet deployment | verifiable build, byte-for-byte hash match |

## Limits — stated plainly

- Devnet cannot trade: Phoenix/Hawkeye are not deployed there. The sandbox is the demo venue.
- Limits apply when an order executes. Price moves, funding, fees, or a stale corridor can still
  lose money inside the limits. The owner can always trade directly.
- Unaudited. Use small amounts. No live fills or outside users yet — no claims beyond the code.

## Repository layout

```text
programs/tetherline/  Pinocchio program (guarded_order, open/update/close mandate)
interface/            shared rules, args, PDAs (host + SBF)
sdk/                  Rust builders + refusal decoder
sandbox/              Axum + LiteSVM judge service (Dockerfile + pinned artifacts)
web/                  Next.js terminal (Overview, Execute, Limits, History, System)
mcp/                  RPC MCP server + sandbox MCP adapter (13 tools)
ts/                   @tetherline/sdk (TypeScript)
tests/tetherline-litesvm/  real-venue LiteSVM matrix
docs/                 gates, deployments, sandbox details
```

