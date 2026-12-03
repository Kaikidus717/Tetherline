# Live app and judge access plan

Goal: a judge opens one URL and tries TETHERLINE in under two minutes — no wallet, no SOL, no
Phoenix-eligible account, and no U.S. venue access.

**Status update 2026-12-03:** the five-route Next.js terminal is built in [`web/`](../web) and
tested against the local LiteSVM sandbox (12 Vitest + 2 Playwright tests). Live venue mode and the
owner wallet flow remain future work. See [`../web/README.md`](../web/README.md).

## Why the devnet program alone is not enough

Phoenix Eternal and Hawkeye are not deployed on devnet, so `open_mandate` cannot succeed there.
A mainnet deployment needs ~0.3075 SOL of rent-exempt deposit plus fees, and must be hosted and
run outside the U.S. A judge should not have to provide either.

## Three judge modes (plus owner mode)

| Mode | Backend | Funds needed | Venue access |
|---|---|---|---|
| **Replay** (`?mode=replay`) | static JSON snapshots from the 14-test LiteSVM matrix | none | none |
| **Sandbox** (`?mode=sandbox`, default) | LiteSVM HTTP service using the real Phoenix/Hawkeye mainnet binaries + TETHERLINE SBF | none | none (local simulation) |
| **Live** (`?mode=live`) | mainnet RPC + server-side demo agent with tiny funds | server-funded | mainnet, non-U.S. only |
| **Owner** (`?mode=owner`) | Solflare wallet + mainnet RPC | owner-funded | mainnet, non-U.S. only |

## Recommended architecture

```text
Next.js 15 terminal (hosted outside the U.S.)
  |-- Replay: /public/replay/*.json (static; works on any CDN)
  |-- Sandbox: POST http://sandbox:8080/simulate  (LiteSVM; no keys, no SOL)
  |-- Live: server API -> mainnet RPC -> tetherline::guarded_order
  `-- Owner: browser wallet -> create/pause/close mandate
```

### 1. Sandbox service (implemented; the key fix)

**Status: built in [`sandbox/`](../sandbox) and validated by 13 sandbox tests against the real
Phoenix/Hawkeye/TETHERLINE SBFs. See [`SANDBOX.md`](SANDBOX.md) for provenance, the full API,
read-only/commit semantics and security limits.**

A small Rust HTTP service (Axum) that reuses `tests/tetherline-litesvm`:
it boots `phoenix-rise-litesvm-test` with the deployed Phoenix Eternal + Hawkeye `.so` files and
the TETHERLINE SBF, creates a fresh owner/agent/trader/mandate, and exposes the real program:

- `GET /health` — artifact SHA-256 provenance, versions, fixture, session count
- `POST /session` — fresh sandbox, returns owner/agent/trader/mandate addresses and limits
- `GET /limits`, `/margin`, `/position`
- `POST /simulate` — readonly preview: accepted/refused, PRE/POST margin and position,
  `TETHERLINE_*` logs, decoded refusal; never commits state
- `POST /place` — executes against the sandbox only (no real funds), returns fill/refusal and the
  mutated mandate/counters; failures roll back atomically
- `POST /pause`, `/resume`, `/close`, `/reset`

Every response carries an `execution` object: `mode=litesvm`, `live=false`, and
`outcome=read|simulated|executed|rejected`. The UI's refusal decoder and max-safe-size ladder call
`/simulate` exactly as they would call mainnet. The service has no secrets, binds `127.0.0.1:8787`
by default, refuses a non-loopback bind unless explicitly overridden, and must sit behind an
authenticated, per-IP rate-limited proxy before any public exposure. This gives judges real
`guarded_order` behavior (including atomic refusal) with zero funds and no live venue access.

### 2. Replay snapshots

Export the real logs from the backend test run (`cargo test -p tetherline-litesvm …`) — the
`TETHERLINE_OK` line and each `TETHERLINE_*` refusal — into committed JSON under
`web/public/replay/`. `?mode=replay` steps through:
oversized order refused → resize → fill → pause → refused. This works even if the sandbox is
down and can be served from a static CDN.

### 3. Live mode (only after a non-U.S. mainnet deploy)

- Deploy the program on mainnet from a funded, non-U.S. operator (see
  [`DEPLOYMENTS.md`](DEPLOYMENTS.md) for the exact ~0.3075 SOL rent math).
- Owner opens one demo mandate on a demo Phoenix subaccount funded with a small amount.
- The app holds the agent key server-side (env/KMS), enforces per-IP rate limits, caps size and
  session count, and leaves `TETHERLINE_ENABLE_TRADING=1` only on the live host.
- Every real transaction links to Solscan; the JSONL audit records request/response.
- Add a jurisdiction notice and disable live mode for U.S. requests. Phoenix is not available in
  the U.S.; the live app must be hosted and run outside it and must not imply U.S. availability.

## UI pieces (implemented in `web/` unless noted)

1. **Built:** Market/status bar with the persistent `LITESVM · LOCAL SIMULATION · NOT LIVE TRADING` badge.
2. **Built:** Order ticket: long/short, base lots, ticks, match limit, minimum fill, last slot.
3. **Built:** PRE/POST margin and position card with API-reported checks and explicit preview labels.
4. **Built:** Refusal feed with rule, `actual`/`limit`, suggestion and raw `TETHERLINE_*` logs.
5. **Not built:** “Largest size tested” ladder from sampled `/simulate` calls.
6. **Not built:** MCP/SDK drawer; the MCP server exists separately.
7. **Not built:** Solflare owner wallet. Judges never need a wallet for sandbox mode.

## Hosting and security

- UI: Vercel with a non-U.S. region (for example `fra1`) or Cloudflare; `?mode=replay` can be
  static.
- Sandbox: Fly.io / Render / Railway outside the U.S.; Docker image; no secrets.
- MCP: the existing Streamable HTTP server (`mcp/src/index.ts`) on the same host, trading
  disabled by default.
- Live: dedicated RPC (Helius), secrets in env/KMS, kill switch, tiny balances, audit log.
- Never send the agent key to the browser. Never claim funds cannot be lost.

## Judge flow

1. Open the URL; sandbox mode is the default.
2. Click **Oversized order** → refused, PRE/POST unchanged, decoded `TETHERLINE_SIZE`.
3. Click **Resize to cap** → accepted, margin diff, counters advance.
4. Click **Pause** → the next order is refused with `TETHERLINE_PAUSED`.
5. Optional: live non-U.S. mode with a tiny server-funded demo.

## Build order

1. **Done:** `sandbox/` Rust service reusing the LiteSVM harness (see [`SANDBOX.md`](SANDBOX.md)).
2. **Done:** `web/` Next.js terminal with the five routes, terminal, risk, history and infrastructure.
3. Snapshot exporter from the backend test logs (replay mode remains a future static path).
4. Deploy UI + sandbox outside the U.S.; add live mode after the mainnet deployment.
