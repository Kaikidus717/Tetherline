# TETHERLINE sandbox service

Status: **implemented and tested locally** (`sandbox/`). The Next.js terminal is not built yet;
this document covers the judge-facing LiteSVM HTTP service that it will call.

The sandbox runs the real TETHERLINE SBF, the deployed Phoenix Eternal/Ember/Hawkeye binaries and
the official `phoenix-rise-litesvm-test` fixture inside one LiteSVM VM per session. It never
fetches from RPC, never touches a live venue, holds no keys, and never spends SOL. Every order is a
real program invocation against real protocol binaries; only the ledger is local.

## Provenance

Pinned artifact values are compiled into `sandbox/src/provenance.rs`. At startup the service hashes
every file it loads, compares it with the pinned value, prints the result, and exposes
`sha256`, `expectedSha256` and `matchesExpected` per artifact on `GET /health`.

| Artifact | Program ID | File | SHA-256 |
|---|---|---|---|
| Phoenix Eternal | `EtrnLzgbS7nMMy5fbD42kXiUzGg8XQzJ972Xtk1cjWih` | `phoenix_eternal-mainnet.so` | `302004ae6d89b08f905ecda265d3fca77ed43ab30475396c150b3b70b91162f4` |
| Ember | `EMBERpYNE6ehWmXymZZS2skiFmCa9V5dp14e1iduM5qy` | `phoenix_ember_program-mainnet.so` | `cbf33bb02b0f6b30dcc8083e80ee7e3e9565647236b084074fc754aa6753ded0` |
| Hawkeye | `RiSeVw3ZjNfsaXPRb4mgaqYaEEt41pNNJoDvVh7pgQj` | `phoenix_hawkeye-mainnet.so` | `20ce7b3580d8ead7000778c7f1622c9d1e4df0525e68b39bb34ff6822795dd84` |
| TETHERLINE | `D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf` | `tetherline_program.so` | `2775913b70d0d56b91cb5686012410e67f3953cf893bc1c31430c38a537e7d1f` |

Protocol binaries are the cached mainnet artifacts fetched once by the 14-test LiteSVM suite
(`PHOENIX_MAINNET_BPF_PROGRAMS=1`). The TETHERLINE artifact is the local SBF build (the same
119,128-byte executable whose hash matched the devnet deployment; see `DEPLOYMENTS.md`).

Fixture:

- Name: `default-localnet.json`
- Source: `rise-public` tag `rise-rust-v0.14.0`, commit `930d60041906c64eb388d74dfdccb1fe70138db6`,
  shipped inside `phoenix-rise-litesvm-test 0.14.0` at
  `rust/litesvm-test/test-fixtures/default-localnet.json`
- SHA-256: `20c1b873dae14b356ec0adf61ebf409f96e4a2948125ebf32a19c1347605f21f`

Toolchain: `solana-cli 4.3.0`, `cargo-build-sbf 4.4.0`, `rustc/cargo 1.100.0`,
`phoenix-rise 0.14.0`, `litesvm 0.16.0`, sandbox crate `0.1.0`.

All five hashes above were recomputed on 2026-12-03 and matched the pinned constants exactly.

## Session initialization

Each `POST /session` starts one OS thread owning one LiteSVM instance. Initialization is:

1. `ArtifactSet::resolve()` resolves the Phoenix/Ember/Hawkeye paths (explicit
   `RISE_SDK_LOCALNET_*_SO` overrides first, then cached mainnet artifacts) and the TETHERLINE SBF,
   then hashes all four files.
2. `default_sdk_localnet_fixture()` loads the fixture; `SdkLocalnetContext::new_with_programs`
   loads Phoenix Eternal, Ember, Hawkeye and TETHERLINE; fixture setup transactions execute; the
   VM warps to slot 200.
3. Actor `taker0` becomes the owner. A deterministic agent signer
   (`tetherline-agent-taker0`, 1 SOL) and the BTC market/orderbook are created.
4. `DelegateTrader` gives the guard PDA authority over the owner's Phoenix trader account.
5. `open_mandate` creates the mandate: expires slot 100,000; max 25 base lots/order; buy ≤ 100,500
   ticks; sell ≥ 99,500 ticks; 100 orders; no cooldown; `allow_flip=1`.
6. `prime_market` submits the oracle, spline and orderbook fixture transactions.
7. The `risk_breach` preset sets `max_maintenance_margin_quote_lots = 1` before opening, so any
   successful Phoenix fill violates the post-trade maintenance cap.
8. A snapshot (limits, margin, position) is returned; the worker then serves commands until TTL,
   close, or manager shutdown.

## HTTP API

All session-scoped routes require the `x-session-id` header returned by `POST /session`.

| Route | Purpose |
|---|---|
| `GET /health` | provenance, versions, fixture, session count; no session header |
| `POST /session` | body `{"preset":"default"}` or `{"preset":"risk_breach"}` |
| `GET /limits` | mandate + current slot + expiry/paused/remaining orders |
| `GET /margin` | Hawkeye `ViewMargin` snapshot |
| `GET /position[?assetId=N]` | Hawkeye `ViewMarginForAsset` snapshot |
| `POST /simulate` | read-only preview of one `guarded_order` |
| `POST /place` | execute one `guarded_order` and commit state |
| `POST /pause`, `POST /resume` | owner `update_mandate` with `paused=1/0` |
| `POST /close` | owner `close_mandate`; the session is then removed |
| `POST /reset` | rebuild the VM from the fixture, same session id |

Order body:

```json
{
  "side": "bid",
  "numBaseLots": 5,
  "priceInTicks": "100500",
  "lastValidSlot": 0,
  "matchLimit": 10,
  "minBaseLotsToFill": 1
}
```

`u64` fields accept either a JSON number or a decimal string. Responses always serialize on-chain
quantities as decimal strings so TypeScript can use `BigInt` without precision loss.

Every response carries an `execution` object:

- `mode`: always `litesvm`
- `live`: always `false`
- `outcome`: `read` (state read), `simulated` (readonly preview), `executed` (committed locally),
  `rejected` (local VM execution failed and rolled back)
- `simulated` / `committed`: booleans
- `signature`, `computeUnits`

### `/simulate` is genuinely read-only

LiteSVM's `simulate_transaction` executes against a readonly account view and never syncs state
back. The harness runs the order twice — once with a Hawkeye `ViewMargin` appended, once with
`ViewMarginForAsset` appended — so the response can report the exact would-be POST margin and
position. Both runs start from the untouched session state. After each request the service reads
the real trader bytes, mandate bytes, margin and position again and compares them with the
pre-request snapshot; any difference aborts with HTTP 500 instead of reporting a preview.
`state.*Unchanged` is therefore `true` for a successful simulation, and the next `/place` still
fills because no counter or orderbook state was consumed. `post` is the previewed margin and
`postPosition` is the previewed position.

### `/place` commits and rolls back atomically

`/place` submits through LiteSVM's committing path. TETHERLINE performs the Phoenix CPI first and
evaluates the post-trade margin rules afterwards. When a rule fails, the runtime discards every
account write from the transaction, including the Phoenix fill and the mandate counter update.

The response does not hardcode rollback claims. `state` is computed from actual before/after
reads:

- `traderBytesUnchanged`: full Phoenix trader account bytes
- `mandateBytesUnchanged`: full mandate account bytes
- `positionUnchanged`: Hawkeye `ViewMarginForAsset`
- `marginUnchanged`: full Hawkeye `ViewMargin`
- `mandateCountersUnchanged`: `orders_used` and `last_order_slot`
- `ordersUsedBefore/After`, `lastOrderSlotBefore/After`
- `paused`

A rejected order also returns `refusal` (`code`, `name`, `rule`, `actual`, `limit`, `suggestion`)
and the raw `TETHERLINE_*` logs. Pre-CPI refusals (size, corridor, pause, expiry) and post-CPI
refusals (maintenance cap, collateral drop, free-collateral floor, net exposure) use the same shape.

## Running

```bash
# one-time: SBF build + cached protocol artifacts (the 14-test suite fetches them once)
tools/build-program.sh
PHOENIX_MAINNET_BPF_PROGRAMS=1 RISE_SDK_LOCALNET_REQUIRE_PROGRAMS=1 tools/test.sh

# local sandbox service (127.0.0.1:8787)
tools/sandbox.sh
# equivalent: cargo run -p tetherline-sandbox

# sandbox integration tests against the real SBFs
tools/test-sandbox.sh
# equivalent: cargo test -p tetherline-sandbox --test api -- --nocapture --test-threads=1
```

Environment:

| Variable | Default | Meaning |
|---|---|---|
| `SANDBOX_BIND` | `127.0.0.1:8787` | listen address; non-loopback is refused unless explicitly allowed |
| `SANDBOX_ALLOW_PUBLIC_BIND` | unset | `1` permits a non-loopback bind (only behind an authenticated proxy) |
| `SANDBOX_SESSION_TTL_SECS` | `1800` | idle TTL per session |
| `SANDBOX_MAX_SESSIONS` | `8` | concurrent VM/thread cap |
| `SANDBOX_MAX_PLACES` | `50` | committing orders per session |
| `SANDBOX_MAX_SIMULATES` | `200` | simulations per session |
| `TETHERLINE_PROGRAM_SO` | `$HOME/tetherline-sbf-target/deploy/tetherline_program.so` | TETHERLINE SBF |
| `RISE_SDK_LOCALNET_*_SO` | unset | explicit Phoenix/Ember/Hawkeye paths |
| `PHOENIX_MAINNET_BPF_PROGRAM_CACHE_DIR` | `$CARGO_TARGET_DIR/deploy/.cache` | cached protocol binaries |

The sandbox refuses to start if `PHOENIX_MAINNET_BPF_PROGRAMS` is enabled: the runtime must load
local cached artifacts and must never fetch from RPC.

## Security and resource limits

- Default bind is loopback. A non-loopback `SANDBOX_BIND` is rejected unless
  `SANDBOX_ALLOW_PUBLIC_BIND=1`; there is no authentication.
- Per-session caps (TTL, places, simulates), a global session cap, a 16 KiB request-body limit,
  serialized commands per session, and `catch_unwind` around fixture setup.
- Session state is in-memory only; a process restart discards it.
- CORS is permissive for local development. This service must not be exposed publicly as-is:
  put it behind an authenticated, per-IP rate-limited reverse proxy first.
- No private keys, no signer, no RPC, no live venue, and no funds exist in the sandbox.

## Validation (2026-12-03)

Commands were run against the real artifacts on WSL2 Ubuntu:

- `cargo test -p tetherline-sandbox --test api -- --test-threads=1`: **10 passed, 0 failed**
  (21.84 s), covering session creation, a real fill, post-CPI maintenance rollback, read-only
  simulation + preview, pause/resume, reset, close, invalid requests, rate limits and session
  isolation.
- `cargo test -p tetherline-litesvm --test backend -- --test-threads=1`: **14 passed, 0 failed**
  (20.09 s). The pre-existing real-venue matrix is unchanged.
- `cargo check --workspace --all-targets`: pass.
- All four SBF SHA-256 values and the fixture SHA-256 matched the pinned provenance table.

An earlier run exposed a request-encoding mismatch: responses serialize prices as decimal strings
but `OrderRequest` only accepted JSON numbers. The API now accepts both shapes, and the full suite
was rerun after the fix.

## Limitations

- The Next.js judge terminal is not built; this is its backend contract.
- No per-IP rate limiting or authentication is implemented in the service itself; do not expose it
  directly to the internet.
- The sandbox proves program behavior against deployed protocol binaries, not mainnet execution.
  It is not a substitute for the non-U.S. mainnet deployment described in `LIVE-APP.md`.
- Each session is a single market (BTC) with the fixture's fixed collateral and orderbook.
