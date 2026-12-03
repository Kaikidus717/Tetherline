# TETHERLINE

**Atomic, risk-bounded perpetuals execution for AI trading agents on Phoenix.**

> Give your agent a trading key, not your account. Its order only lands if it obeys your
> mandate and Phoenix + Hawkeye accept the resulting margin state. Otherwise the entire
> transaction — fill included — reverts.

Built for the Phoenix × World × Solflare hackathon (Dec 2–8, 2026). This repository contains the
on-chain Pinocchio program, Rust and TypeScript SDKs, an MCP server for agents, a real-venue
LiteSVM test matrix, and the institutional Next.js execution-control terminal. The program is
deployed on Solana devnet; the terminal runs against the local LiteSVM sandbox.

## Status at a glance

| | |
|---|---|
| **Devnet program** | [`D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf`](https://solscan.io/account/D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf?cluster=devnet) — deployed 2026-12-03, on-chain bytes hash-match the repo build |
| **Verifiable build** | `solana-verify 0.5.2` SBPF v3 rebuild matches the deployed program hash (`2b83c80a…`) |
| **Mainnet** | **Not deployed.** Phoenix is not available in the U.S.; any mainnet deployment must be hosted and run outside the U.S. |
| **Real-venue tests** | **14/14** LiteSVM tests against the deployed Phoenix Eternal + Hawkeye mainnet binaries |
| **Sandbox service** | **13/13** sandbox tests against the real Phoenix/Hawkeye/TETHERLINE SBFs; localhost-only, no keys, no RPC ([`docs/SANDBOX.md`](docs/SANDBOX.md)) |
| **SDK / MCP tests** | **30/30** TypeScript tests (22 SDK + 8 MCP) |
| **Frontend tests** | **12** Vitest unit/component tests + **2** Playwright browser flows (desktop judge flow + mobile shell) |
| **Live trading on devnet** | **No** — Phoenix Eternal and Hawkeye are not deployed on devnet, so no trader account, mandate or fill can exist there |
| **Judge terminal** | **Built** — five-route Next.js execution-control terminal against the real sandbox ([`web/README.md`](web/README.md)) |
| **Traction** | **Zero** outside users so far (honest count; no invented usage) |
| **Audit** | **Internal security/test audit only** (2026-12-03); no external audit. Use small amounts. |
| **Safety claims** | None beyond the code: limits apply at execution time. This project never claims "cannot lose funds" or "cannot get liquidated." |

## The problem

A Phoenix `position_authority` cannot withdraw collateral, but it can place any order. A buggy
bot, hallucinating LLM agent, or leaked key can still lose the account's collateral through
oversized orders, bad prices, or rapid churn. Off-chain risk checks go stale before the fill
and can be bypassed by a leaked key.

TETHERLINE delegates Phoenix `position_authority` to a program PDA (the **guard**) and makes
`guarded_order` the agent's only route to the venue. The owner keeps deposits, withdrawals,
delegation, pause, and close.

## Architecture

```text
Owner wallet (authority: deposits, withdrawals, DelegateTrader, pause, close)
  |  DelegateTrader -> position_authority = guard PDA
  |  (optional) funds an isolated Phoenix subaccount (portfolio, subaccount)
  v
Phoenix trader account  <--- Hawkeye ViewMargin / ViewMarginForAsset
  ^
  |  only the guard PDA can sign delegated market orders (invoke_signed)
TETHERLINE::guarded_order
  ^
  |  signs the outer instruction (no withdrawal rights)
Agent key (untrusted)
```

PDAs, keyed by the Phoenix trader account:

- `["mandate", trader_account]` — owner policy and session counters
- `["guard", trader_account]` — signer of Phoenix `PlaceMarketOrderDelegated`

Instruction flow:

```text
guarded_order:
  1. agent signer, pause, expiry, trader/orderbook/program key checks
  2. size cap, price corridor, cooldown, session cap, fill/last-slot checks
  3. PRE Hawkeye ViewMargin (copy before any other CPI)
     + PRE ViewMarginForAsset when position guardrails need it
  4. Phoenix PlaceMarketOrderDelegated, signed by the guard PDA
  5. decode matching-engine return data immediately (V5 posted-lot check)
  6. POST Hawkeye ViewMargin
  7. always-on rules + risk-reducing unwind exception
  8. only then: orders_used += 1, last_order_slot = clock.slot
```

Any error after step 4 reverts the Phoenix fill with the rest of the transaction. That is the
core product: execution-time, on-chain enforcement, not a pre-flight suggestion.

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

**Atomicity:** the mandate counters commit only after every rule passes. If a POST rule fails,
the Phoenix fill is rolled back by Solana atomicity. The LiteSVM test asserts the trader
account bytes are identical before and after a breaching order.

## Devnet deployment

| Field | Value |
|---|---|
| Cluster | **devnet** |
| Program ID | `D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf` |
| ProgramData address | `4VnBo93js3fUwEznpeLMRnAem6GoaVepZPdGasoNJk2k` |
| Program account | [`Solscan`](https://solscan.io/account/D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf?cluster=devnet) |
| Deploy transaction | [`3yvUtfQGLPFeNKW1fkfyJ2hk2j4oypMbTCgFrGNDCCS9dPy8cN8siZVwfzCXNLuKFioNUKRaGmKngzxu6gaLnooB`](https://solscan.io/tx/3yvUtfQGLPFeNKW1fkfyJ2hk2j4oypMbTCgFrGNDCCS9dPy8cN8siZVwfzCXNLuKFioNUKRaGmKngzxu6gaLnooB?cluster=devnet) |
| Deploy slot / time | `529004079` / `2026-12-03T03:08:29-08:00` (finalized) |
| Upgrade authority | `D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf` (`.keys/tetherline-keypair.json`, local, gitignored) |
| Authority transaction | [`4h2pD3Zje1rfSvtK8QU5j26mWvZV88YCq6km4L13PDNtb9hGbjZCnZXRrj3pc33ZTgCWkEbU97C1dFFos1jdhaH8`](https://solscan.io/tx/4h2pD3Zje1rfSvtK8QU5j26mWvZV88YCq6km4L13PDNtb9hGbjZCnZXRrj3pc33ZTgCWkEbU97C1dFFos1jdhaH8?cluster=devnet) |
| Program data length | `119,128` bytes |
| SHA-256 (local build = on-chain dump) | `2775913b70d0d56b91cb5686012410e67f3953cf893bc1c31430c38a537e7d1f` |

This is a **program deployment, not a venue deployment**. `solana program dump` of the on-chain
programdata hashes identically to the locally built `tetherline_program.so`, so the deployed
bytes match this repository. The reproducible upgrade path was exercised at slot `529005141`
(signature `2YXftV7T…`) with the same hash and authority. Phoenix Eternal (`Etrn…`) and Hawkeye
(`RiSe…`) return `AccountNotFound` on devnet, so no mandate can be opened and no fill can happen
there. Live margin/simulate/place flows still require a mainnet deployment (outside the U.S.), a
local fork, or the LiteSVM harness.

Full record: [`docs/DEPLOYMENTS.md`](docs/DEPLOYMENTS.md).

### Verifiable build

`solana-verify 0.5.2` (official Linux release, asset SHA-256 `b9d5ccce…`) reports the same
executable hash for the local artifact and the deployed devnet program:

```bash
solana-verify get-executable-hash $HOME/tetherline-sbf-target/deploy/tetherline_program.so
# 2b83c80ad7e2d2b1d08b8b35ff5b454d0f76b28a42ec9c21a24a24c73113d324
solana-verify get-program-hash -u devnet D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf
# 2b83c80ad7e2d2b1d08b8b35ff5b454d0f76b28a42ec9c21a24a24c73113d324
```

The raw file check also matches: the local `.so` and `solana program dump` of the on-chain
programdata both SHA-256 to
`2775913b70d0d56b91cb5686012410e67f3953cf893bc1c31430c38a537e7d1f`.

Reproduce:

```bash
# WSL2 Ubuntu, Solana CLI 4.3.0, cargo-build-sbf 4.4.0 (platform-tools 1.57), Docker for solana-verify
cargo install solana-verify --locked   # or the official v0.5.2 Linux release binary

CARGO_TARGET_DIR="$HOME/tetherline-sbf-target" \
  cargo build-sbf --manifest-path programs/tetherline/Cargo.toml
solana-verify get-executable-hash "$HOME/tetherline-sbf-target/deploy/tetherline_program.so"
solana-verify get-program-hash -u devnet D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf

# Deterministic SBPF v3 rebuild, then compare the same two hashes
solana-verify build --arch v3 --library-name tetherline_program
```

`solana-verify build --arch v3 --library-name tetherline_program` rebuilds in the pinned
Solana 4.3.0 Docker image and reproduces the same hash. **Use `--arch v3`**: the CLI default
(`v0`) produces a different artifact, while the deployed program was built for SBPF v3. With a
warm image cache the rebuild takes about a minute and reports
`2b83c80ad7e2d2b1d08b8b35ff5b454d0f76b28a42ec9c21a24a24c73113d324`.

The rebuild prints the same hash; compare it with the two commands above.

`solana-verify verify-from-repo` / the OtterSec PDA attestation is **not** posted because this
repository has no public remote yet; the local/on-chain executable hash match is the proof, and
the attestation can be added once the repo is public.

## What runs where

| Environment | Program | Phoenix / Hawkeye | What can be demonstrated |
|---|---|---|---|
| **LiteSVM (repo tests)** | local SBF build | deployed **mainnet** binaries loaded locally | 14-test real-venue matrix: fills, refusals, atomic rollback, delegation, close |
| **Sandbox service** | local SBF build | cached **mainnet** binaries loaded locally | HTTP judge path: session, `/simulate`, `/place`, rollback proof, pause/resume/close/reset |
| **Solana devnet** | deployed `D9Cd…` | **absent** (`AccountNotFound`) | program is live/executable; byte-for-byte build proof |
| **Solana mainnet** | **not deployed** | deployed | nothing yet; this is the next deployment step, outside the U.S. |

The devnet deployment deliberately proves the build/deploy/authority pipeline without pretending
the venue works there. The product evidence remains the LiteSVM matrix in
[`docs/GATES.md`](docs/GATES.md).

## How judges will try it (live app plan)

The devnet deploy cannot trade because Phoenix/Hawkeye do not exist there. The live app solves
that with three modes, so a judge can try the bounded-agent flow without funds or a U.S.-restricted
Phoenix connection:

| Mode | What runs | Requires |
|---|---|---|
| **Replay** (`?mode=replay`) | committed real snapshots from the LiteSVM matrix: PRE/POST margin, fills, refusals, decoded `TETHERLINE_*` reasons | browser only |
| **Sandbox** (`?mode=sandbox`, default) | a LiteSVM HTTP service running the real Phoenix/Hawkeye binaries + TETHERLINE SBF; full fills/refusals with no keys and no SOL | sandbox container + UI |
| **Live (non-U.S.)** | real `guarded_order` on a mainnet deployment, signed by a server-side agent key with tiny funds, against an owner-created demo mandate; Pause/Resume and Solscan links | mainnet program + non-U.S. host + demo funds |

Implementation path:

1. **Built:** `sandbox/` is a Rust/Axum service that reuses `tests/tetherline-litesvm` and serves
   `/session`, `/limits`, `/margin`, `/position`, `/simulate`, `/place`, `/pause`, `/resume`,
   `/close`, `/reset` and `/health`. It binds to `127.0.0.1:8787` by default, never fetches from
   RPC and has no keys. It has no authentication: public deployment requires an authenticated
   reverse proxy with per-IP rate limiting. See [`docs/SANDBOX.md`](docs/SANDBOX.md).
2. **Built:** the five-route Next.js terminal in `web/` runs against the sandbox by default:
   Command Center, Execution Terminal, Risk & Mandates, Execution History and Infrastructure.
   Judges need no wallet. See [`web/README.md`](web/README.md).
3. Pre-open one live demo mandate on a demo Phoenix subaccount funded with a small amount. Keep
   the agent key server-side, cap size/session, rate-limit per IP, and never send the key to the
   client.
4. Host outside the U.S. (for example a non-U.S. Vercel region) with a Phoenix availability notice.
   Replay/sandbox remain available everywhere; live mode is the only venue-connected path.
5. Every attempt appends to the JSONL audit and links to Solscan when a real transaction exists.

Full design: [`docs/LIVE-APP.md`](docs/LIVE-APP.md).

**Mainnet cost note:** a Solana program account cannot skip rent. `solana rent 119128` prices the
programdata at **0.3070842 SOL** and the 36-byte program account at **0.0004223 SOL** (≈0.3075 SOL
total, plus buffer/fees). The deposit is recoverable by closing the program, but there is no free
mainnet faucet or rent-free deploy. That is why the live venue mode needs a funded, non-U.S.
operator; the replay/simulate modes are how judges try the app before that exists.

## 3-line integration (Rust SDK)

```rust
// Owner: derive the trader PDA and DelegateTrader -> guard PDA first.
let open = tetherline_sdk::build_open_mandate_ix(owner, trader_account, orderbook, &open_args);

// Agent: one bounded order; the guard PDA signs the Phoenix CPI inside the program.
let order = tetherline_sdk::build_guarded_order_ix(
    agent, trader_account, perp_asset_map, orderbook, &gti, &atb, &order_args,
)?;
```

`update_mandate` changes limits / rotates the agent / pauses. `close_mandate` atomically sends
Phoenix `DelegateTrader` back to the owner and closes the mandate account.

## Quick start (WSL)

Prerequisites: WSL2 Ubuntu, Rust stable, Solana CLI 4.3+ (`cargo-build-sbf` 4.4), Node 24 + corepack
for the TypeScript workspace, and network access for the first run (the test harness fetches the
deployed Phoenix Eternal + Hawkeye `.so` from mainnet RPC and caches it).

```bash
cd /path/to/Tetherline

# Build the SBF artifact into $HOME/tetherline-sbf-target/deploy/
CARGO_TARGET_DIR="$HOME/tetherline-sbf-target" \
  cargo build-sbf --manifest-path programs/tetherline/Cargo.toml

# 14 real-venue LiteSVM tests
export PHOENIX_MAINNET_BPF_PROGRAMS=1
export RISE_SDK_LOCALNET_REQUIRE_PROGRAMS=1
export TETHERLINE_PROGRAM_SO="$HOME/tetherline-sbf-target/deploy/tetherline_program.so"
export CARGO_TARGET_DIR="$HOME/tetherline-host-target"
cargo test -p tetherline-litesvm --test backend -- --nocapture --test-threads=1

# 13 sandbox tests against the same real binaries (no RPC, no keys)
tools/test-sandbox.sh
# equivalent: cargo test -p tetherline-sandbox --test api -- --test-threads=1

# Run the local judge-facing sandbox on 127.0.0.1:8787
tools/sandbox.sh
# equivalent: cargo run -p tetherline-sandbox

# 21 pure rule/layout tests
cargo test -p tetherline-interface

# Devnet deploy + verification (requires a funded devnet payer; see docs/DEPLOYMENTS.md)
solana program deploy "$TETHERLINE_PROGRAM_SO" \
  --program-id .keys/tetherline-keypair.json \
  --url devnet \
  --keypair "$HOME/.config/solana/id.json"
solana program show D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf --url devnet
solana program dump D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf /tmp/tetherline-devnet.so --url devnet
sha256sum "$TETHERLINE_PROGRAM_SO" /tmp/tetherline-devnet.so

# TypeScript SDK + MCP (Node 24; pnpm pinned via corepack)
corepack pnpm install
corepack pnpm check          # build + typecheck + 30 TS tests + 12 web tests

# Institutional frontend (sandbox above must be running)
corepack pnpm --dir web dev        # http://127.0.0.1:3000
corepack pnpm --dir web typecheck
corepack pnpm --dir web build
corepack pnpm --dir web test       # 12 Vitest tests
corepack pnpm --dir web test:e2e   # 2 Playwright flows, web + sandbox running
```

No devnet or mainnet transactions are sent by the test suite; everything runs in LiteSVM against
the real deployed program binaries and the official Rise fixture. The deploy commands are the only
steps that send a devnet transaction.

## TypeScript SDK + MCP

- **`@tetherline/sdk`** ([`ts/README.md`](ts/README.md)): exact instruction builders, PDA/state
  decoding, `getLimits`, `readMargin`, `readPosition`, `simulateOrder`, `placeOrder`,
  `findLargestSafeSize`, provenance tags, and the structured `TETHERLINE_*` refusal decoder.
- **`@tetherline/mcp`** ([`mcp/README.md`](mcp/README.md)): standard MCP server over stdio or
  Streamable HTTP (`/api/mcp`) with `get_limits`, `get_margin`, `get_position`,
  `simulate_order`, and `place_order`; append-only JSONL audit; trading disabled by default.

`place_order` is gated by `TETHERLINE_ENABLE_TRADING=1` and simulates first by default. Live
simulate/place calls require a working Phoenix venue: mainnet (outside the U.S.) or a local
fork. The TypeScript tests are unit/in-memory tests and touch no RPC or funds. The devnet
deployment alone is not enough for live venue calls because Phoenix/Hawkeye are absent there.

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

Minimums use `0` for disabled; maximums use `u64::MAX` for disabled. Open/update require a size
cap, both corridor prices, a future expiry (open only), a positive collateral floor, and a
non-inverted corridor (`min_sell <= max_buy`).

## Instructions and account order

| Instruction | Accounts (in order) | Signer |
|---|---|---|
| `open_mandate` | owner (w,s), trader (r), orderbook (r), mandate (w), guard (w), system program | owner |
| `update_mandate` | owner (s), mandate (w) | owner |
| `guarded_order` | agent (s), mandate (w), guard (w), trader (w), Phoenix (r), log authority (r), global config (w), perp asset map (w), orderbook (w), spline (w), Hawkeye (r), global-trader-index arenas (w...), active-trader-buffer arenas (w...) | agent |
| `close_mandate` | owner (w,s), mandate (w), trader (w), Phoenix (r), log authority (r), global config (r) | owner |

`guarded_order` arguments: side, base lots, limit price, last valid slot, match limit, minimum
fill, and the GTI/ATB account counts. The program builds the Phoenix order packet itself
(IOC, no resting flags, `ReduceOnly` only when the mandate says so) and signs as the guard PDA.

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

Successful fills log:

```text
TETHERLINE_OK side=0 size=5 price=100500 base_in=0 base_out=5 quote_in=50267588 quote_out=0
  pre_collateral=... post_collateral=... pre_free=... post_free=...
  pre_maint=... post_maint=... liquidatable=0 drop=17588
  risk_reducing=0 state_exception=0 orders_used=1 last_slot=200
```

Codes live in `interface/src/error_codes.rs` (6000–6044); `sdk/src/decode.rs` maps them to
names and next-step suggestions, and parses the `TETHERLINE_*` logs.

## V3 finding: collateral vs unrealized PnL

On the real venue, a 5-lot BTC fill produced:

- `PRE.collateral_quote_lots = 10,000,000,000,000`
- `POST.collateral_quote_lots = 9,999,999,982,412` (**drop 17,588** — the taker fee)
- `POST.unrealized_pnl_quote_lots = -250,000`
- `POST.effective_collateral_quote_lots = collateral + discounted_unrealized_pnl`

**Conclusion:** `collateral_quote_lots` reflects fees/realized changes, not unrealized PnL.
The per-order drop rule is therefore a **fee/realized-loss limit**; unrealized risk is covered
by the price corridor, size cap, `is_liquidatable`, and the maintenance ceiling. The tests
assert `effective = collateral + discounted_unrealized` so the semantics cannot silently drift.

## v3 feature status

**Implemented on-chain:** side-aware sizing, max net exposure, anti-flip, reduce-only mode and
unwind flow, mandatory non-liquidatable check, free/collateral floors, maintenance ceiling,
per-order collateral drop, risk-reducing exception, PRE/POST margin logging, price corridor,
match/min-fill pass-through, cooldown/session cap, pause/expiry, agent rotation, atomic close.

**Built off-chain:** the TypeScript SDK (`@tetherline/sdk`) and MCP server
(`@tetherline/mcp`) with `get_limits`, `get_margin`, `get_position`, `simulate_order`,
`place_order`, a sampled max-safe-size helper, structured `TETHERLINE_*` refusals, provenance
tags, and an append-only JSONL audit trail. `place_order` is gated behind an explicit operator
flag and simulates first by default.

**Deployed:** the program is live on devnet (see above). **Not deployed to mainnet.**

**Next (UI / venue deploy):** mark-vs-oracle and funding telemetry, multi-collateral haircut
display, PRE/POST margin card, JSONL replay verification, Next.js terminal, Solflare wallet
flow, and a mainnet deployment run outside the U.S. See the deferred feature list at the end of
this README.

## Verification gates (V1–V7)

| Gate | Result | Evidence |
|---|---|---|
| **V1** — Rise reference test | **PASS** | `market_orders.rs` unmodified against the real mainnet Phoenix/Hawkeye binaries: `test market_limit_and_cancel_flow_executes ... ok`, `EXIT=0` (rise-public commit `930d600`). |
| **V2** — delegated PDA path | **PASS** | A guard PDA set via `DelegateTrader` fills through **`PlaceMarketOrderDelegated`**. `delegated_guard_order_fills_under_limits` fills 5 BTC lots; `PlaceMarketOrder` is the wrong path for a PDA position authority. |
| **V3** — collateral semantics | **PASS / observed** | `collateral_quote_lots` excludes unrealized PnL; `effective_collateral_quote_lots` includes it. Drop rule relabeled as a fee/realized-loss limit (numbers above). |
| **V4** — atomic rollback | **PASS** | `v4_breaching_order_rolls_back_fill_and_counters` forces a POST maintenance breach; Phoenix trader account bytes are identical before/after, `orders_used == 0`, `position_count == 0`. |
| **V5** — no resting remainder | **PASS** | The program rejects any non-zero `num_base_lots_posted`/`num_quote_lots_posted`; every IOC fill in the matrix reports zero posted lots. |
| **V6** — compute / tx size | **PASS** | 108,394 CU (two `ViewMargin` + order) and 122,334 CU (three Hawkeye views + order). Budget set to 200,000 (~1.6× max measured); no lookup tables needed (~13 accounts). |
| **V7** — jurisdiction/environment | **PASS (scope stated)** | Real-venue tests are LiteSVM-only against locally loaded mainnet binaries. The program is deployed on **devnet** only; Phoenix/Hawkeye are absent there, so no live venue flow runs on devnet. No mainnet deployment. Phoenix is not available in the U.S.; any mainnet deployment must be hosted and run outside the U.S. and must not imply U.S. availability. |

## Test matrix (all passing, real venue)

`cargo test -p tetherline-litesvm --test backend` runs 14 tests serially:

| Test | What it proves |
|---|---|
| `delegated_guard_order_fills_under_limits` | V2 fill, counters, PRE/POST margin, V5, V6 CU |
| `wrong_agent_signer_is_rejected` | Only `mandate.agent` can trade |
| `non_owner_cannot_update_or_close` | Owner-only mutation/close |
| `size_zero_and_corridor_rules_reject_before_cpi` | Size/price failures touch no venue state |
| `pause_expiry_cooldown_and_order_cap_are_enforced` | Pause, expiry, cooldown, session cap |
| `v4_breaching_order_rolls_back_fill_and_counters` | Atomic rollback of a real fill |
| `risk_reducing_unwind_in_breach_is_accepted_and_increase_rejected` | Risk-reducing exception; harmful increase refused |
| `anti_flip_and_net_exposure_guardrails` | v3 position guardrails (3 Hawkeye views, 122k CU) |
| `close_mandate_revokes_guard_and_closes_account` | Position authority reset to owner; account closed |
| `wrong_market_and_program_accounts_are_rejected` | Orderbook / Phoenix / Hawkeye mismatch refusal |
| `direct_phoenix_bypass_is_rejected` | Agent cannot call Phoenix directly (`IncorrectAuthority`) |
| `collateral_drop_limit_blocks_fee_heavy_fill_and_rolls_back` | Fee/realized drop cap + rollback |
| `owner_can_rotate_agent` | Agent rotation; old key stops working |
| `reduce_only_mode_blocks_increases_and_allows_reductions` | Reduce-only mandate mode |

The pure rule layer has 21 additional host tests (`cargo test -p tetherline-interface`): corridor, size,
cooldown, expiry, min-fill, liquidatable, drop, floors, maintenance cap, risk-reducing exception,
anti-flip, net exposure, reduce-only, mandate layout (250 bytes), and Borsh round-trip.

The TypeScript packages add **30 tests** (`corepack pnpm test`): 22 SDK tests (exact Rust Borsh
vectors, account order, mandate layout, fixture PDA derivation, log/refusal decoding, non-
monotonic max-safe-size) and 8 MCP tests (handlers + in-memory MCP registration and tool calls).
These are unit/in-memory tests; they touch no RPC or funds, and live simulate/place awaits a
working Phoenix venue (mainnet outside the U.S., or a fork).

Detailed evidence and raw log excerpts: [`docs/GATES.md`](docs/GATES.md).

## Limits to state

- **The devnet deployment cannot trade.** Phoenix Eternal and Hawkeye are not deployed on
  devnet; `open_mandate` requires a Phoenix-owned trader account, so no mandate can be opened
  there. Devnet proves the program build/deploy, not venue behavior.
- Limits apply **when the order executes**. Later price moves, funding, fees, or a stale
  corridor can still liquidate or lose money.
- The price corridor is fixed until the owner updates it; a stale corridor can block trading or
  loosen protection.
- Reverted transactions still cost network fees. Keep little SOL in the agent wallet.
- The owner can always trade directly; TETHERLINE only constrains the delegated agent.
- The collateral-drop rule is a fee/realized-loss limit after V3; unrealized PnL is handled by
  the venue's `is_liquidatable`/maintenance checks, the corridor, and the size cap.
- One market and one mandate per trader PDA. GTI/ATB arenas must fit the 24-account CPI scratch
  (the live fixture uses one of each).
- The guard PDA permanently holds its rent-exempt lamports; re-opening a mandate reuses it.
- **Unaudited. Use small amounts.** Devnet only right now; no mainnet deployment.

## Upgrade authority

**Devnet program:** `D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf`.

The devnet upgrade authority is the same program keypair: `D9Cd…`, stored locally at
`.keys/tetherline-keypair.json` (gitignored, not committed). Authority was set in transaction
[`4h2p…`](https://solscan.io/tx/4h2pD3Zje1rfSvtK8QU5j26mWvZV88YCq6km4L13PDNtb9hGbjZCnZXRrj3pc33ZTgCWkEbU97C1dFFos1jdhaH8?cluster=devnet).
It is **not revoked**. Before any mainnet deployment: move authority to a multisig or revoke it
after the final deploy. The program itself has no admin instruction and no instruction that can
withdraw or transfer user funds.

The mainnet deployment (when it happens) must be run outside the U.S., with its own authority
policy, verifiable build, and Solscan record. None of those mainnet claims exist yet.

## Prior work and positioning

- Phoenix/Rise: `phoenix-rise` 0.14.0 `cpi` instructions and account orders, Hawkeye
  `ViewMargin`/`ViewMarginForAsset`, and `phoenix-rise-litesvm-test` 0.14.0 fixtures. No
  program IDs, instruction names, or account layouts were invented.
- This week: TETHERLINE program, Rust SDK/builders/decoder, pure rule tests, real-venue test
  matrix, devnet deployment, and gate evidence. No prior TETHERLINE code.
- Do **not** claim "first". The Guardrail comparison from the spec has not been independently
  verified against its code yet.

## Traction

**Zero.** No outside builders or traders have used TETHERLINE. No live fills, no refusal
transactions, no signatures from outside users, and no testimonials. Everything in this
repository is our own test traffic. We will report real counts with signatures and label our
own traffic when there are any.

Next: invite 5–10 agent/bot builders to review the SDK/MCP with tiny size once a venue-capable
deployment exists, request a 15-minute Phoenix review of delegation and margin semantics, and
publish the raw counts.

## Status and next steps

**Done:** on-chain program, Rust SDK, TypeScript SDK, MCP server, 14-test real-venue LiteSVM
matrix, **judge-facing sandbox service with 13 passing sandbox tests**, **five-route Next.js
execution-control terminal with 12 Vitest and 2 Playwright tests**, 21 host rule tests,
30 TypeScript tests, V1–V7 evidence, **devnet deployment with a solana-verify SBPF v3 rebuild
match**, and this README.

**Not done:**

1. **Live venue mode** — the terminal runs against the local LiteSVM sandbox only. A server-side
   live agent/owner flow on a non-U.S. mainnet deployment is not built; judges need no wallet.
2. **Mainnet deployment outside the U.S.** — devnet has no Phoenix/Hawkeye, so a live venue
   deployment (with a dedicated RPC, verifiable build, Solscan links, and authority policy) is
   still required. Devnet is not a substitute.
3. **Traction** — zero; see above.

Deferred until after the core: multi-collateral haircut UI, mark/oracle/funding telemetry,
JSONL audit/replay beyond committed snapshots, multi-market mandates, limit orders, liquidation
distance, and funding-specific features.

## Repository layout

```text
interface/                 shared Mandate/args/rules/PDAs/tags (host + SBF)
programs/tetherline/       Pinocchio program
  src/state.rs             mandate load/store
  src/bounds.rs            re-export of pure rules
  src/error.rs             TETHERLINE_* logs + custom codes
  src/context.rs           account parsing and key/owner checks
  src/phoenix.rs           Hawkeye + Phoenix CPIs, return data
  src/open_mandate.rs
  src/update_mandate.rs
  src/guarded_order.rs
  src/close_mandate.rs
  src/system.rs            minimal System CPI (prefund-safe create)
sdk/                       Rust instruction builders, PDAs, revert decoder
sandbox/                   Axum + LiteSVM judge-facing HTTP service (localhost, no keys)
web/                       Next.js 15 execution-control terminal (five routes, real sandbox API)
ts/                        @tetherline/sdk (client, builders, decoder, max-safe-size)
mcp/                       @tetherline/mcp (stdio + Streamable HTTP, audit)
package.json               pnpm workspace (SDK + MCP + web)
tests/tetherline-litesvm/  real Phoenix/Hawkeye LiteSVM harness + matrix
docs/GATES.md              V1–V7 evidence
docs/DEPLOYMENTS.md        devnet deployment record (IDs, signatures, hashes)
docs/LIVE-APP.md           live-app modes + judge access plan
docs/SANDBOX.md            sandbox provenance, API, security, validation results
```

## Implementation notes

- The v3 specification's runtime section requires a **Pinocchio** program, so TETHERLINE is
  Pinocchio (no Anchor). This also lets the program use the official `phoenix-rise` CPI helpers
  directly. It is why the deploy workflow uses `cargo-build-sbf` + `solana program deploy`
  rather than `anchor deploy`.
- The spec lists `pinocchio 0.9.4` and `solana-pubkey ~3.0`; the published
  `phoenix-rise 0.14.0` CPI crate pins `pinocchio 0.9.3` and `solana-pubkey 4.x`. TETHERLINE
  uses those exact versions so its `AccountInfo` types match the venue CPI helpers. No 0.9.4
  functionality is required.
- The system-program CPI is hand-encoded from the stable `solana-system-interface` ABI
  (Transfer/Allocate/Assign) because `pinocchio-system` currently tracks Pinocchio 0.12 and
  conflicts with the LiteSVM `solana-address` version. This also enables prefund-safe PDA
  creation, so a griefer cannot block `open_mandate` by sending lamports to the mandate PDA.

Built with WSL2 Ubuntu, Solana CLI 4.3.0 / `cargo-build-sbf` 4.4.0 (platform-tools 1.57),
`phoenix-rise` 0.14.0, LiteSVM 0.16.0, and the Rise LiteSVM fixture from
`Ellipsis-Labs/rise-public` commit `930d600`. TypeScript side: Node 24.13, pnpm 9.15.9,
TypeScript 5.9.3, `@ellipsis-labs/rise` 0.11.1, `@solana/web3.js` 1.99.0, and
`@modelcontextprotocol/sdk` 1.32.2.

The deployed devnet build hash is
`2775913b70d0d56b91cb5686012410e67f3953cf893bc1c31430c38a537e7d1f`; see
[`docs/DEPLOYMENTS.md`](docs/DEPLOYMENTS.md) for the full record.






