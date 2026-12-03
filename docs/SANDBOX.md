# TETHERLINE sandbox service

Status: **implemented and tested locally** (`sandbox/`). The Next.js terminal is not built yet;
this document covers the judge-facing LiteSVM HTTP service that it will call.

The sandbox runs the real TETHERLINE SBF, the deployed Phoenix Eternal/Ember/Hawkeye binaries and
the official `phoenix-rise-litesvm-test` fixture inside one LiteSVM VM per session. It never
fetches from RPC, never touches a live venue, holds no keys, and never spends SOL. Every order is a
real program invocation against real protocol binaries; only the ledger is local.

The judge-facing Next.js terminal in [`../web`](../web) consumes this API through a same-origin
proxy; see [`../web/README.md`](../web/README.md) and [`screenshots/`](screenshots/).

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

## Session identifiers and secret material

- `POST /session` returns `s-` followed by 64 lowercase hex characters: 32 bytes (256 bits) from
  the operating-system CSPRNG (`getrandom`). IDs are not timestamp/counter based and contain no
  fixture data.
- Collisions are checked against the live session map while the slot is reserved under one lock.
  After 8 collisions the request fails rather than replacing a live session.
- The ID is a bearer capability for one in-memory session. Clients send it only in
  `x-session-id`. The service does not log session IDs, and worker thread names are generic.
- Fixture signing keys, deterministic agent seeds and `keypair_base_seed` are never serialized.
  Responses contain only public keys/addresses, margin, position and program logs. Tests assert
  that the agent seed string and seed field never appear in session or order responses/logs.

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
| `SANDBOX_MAX_RESETS` | `10` | VM rebuilds per session; resets do not restore other budgets |
| `TETHERLINE_PROGRAM_SO` | `$HOME/tetherline-sbf-target/deploy/tetherline_program.so` | TETHERLINE SBF |
| `RISE_SDK_LOCALNET_*_SO` | unset | explicit Phoenix/Ember/Hawkeye paths |
| `PHOENIX_MAINNET_BPF_PROGRAM_CACHE_DIR` | `$CARGO_TARGET_DIR/deploy/.cache` | cached protocol binaries |

The sandbox refuses to start if `PHOENIX_MAINNET_BPF_PROGRAMS` is enabled: the runtime must load
local cached artifacts and must never fetch from RPC.

## Security and resource limits

- Default bind is loopback. A non-loopback `SANDBOX_BIND` is rejected unless
  `SANDBOX_ALLOW_PUBLIC_BIND=1`; there is no authentication. This is enforced by a unit-tested
  `validate_bind` helper and by the compiled binary.
- Session identifiers are 256-bit CSPRNG values (see above), so they cannot be guessed or
  enumerated. Concurrent creates reserve slots atomically: with one slot free, exactly one create
  succeeds and the rest receive HTTP 429.
- Per-session caps (TTL, places, simulates, resets), a global session cap, a 16 KiB request-body
  limit, serialized commands per session, and `catch_unwind` around fixture setup.
- The place/simulate budgets deliberately survive `/reset`; reset has its own cap
  (`SANDBOX_MAX_RESETS`). A client cannot bypass rate limits by resetting the VM.
- Session isolation under concurrent requests is covered by a test that places orders in two
  sessions simultaneously and verifies independent counters and positions.
- Session state is in-memory only; a process restart discards it.
- CORS is permissive for local development. **Do not expose this service directly.** Any public
  deployment must sit behind an authenticated reverse proxy with per-IP rate limiting; the service
  itself has no users, authentication, or per-IP limits. Public hosting is deliberately not
  enabled by this repository.
- No private keys, no user signer, no RPC, no live venue, and no funds exist in the sandbox.

## Validation (2026-12-03 security/test audit)

Commands were run against the real artifacts on WSL2 Ubuntu. Every count below is from the actual
run; nothing was skipped.

- `cargo test -p tetherline-sandbox --test api -- --test-threads=1`:
  **13 executed, 13 passed, 0 failed, 0 ignored** (35.35 s). Covers session creation with CSPRNG
  IDs and seed-leak checks, a real fill, post-CPI rollback, read-only simulation + preview,
  pause/resume, reset, close, invalid requests, reset-proof per-session limits, reset cap,
  concurrent cross-session isolation, concurrent session-cap enforcement, and the loopback bind
  guard.
- `cargo test -p tetherline-sandbox --lib`: **1 executed, 1 passed, 0 failed, 0 ignored**
  (256-bit random hex ID format and uniqueness over 64 samples).
- `cargo test -p tetherline-litesvm --test backend -- --test-threads=1`:
  **14 executed, 14 passed, 0 failed, 0 ignored** (26.78 s). The setup now panics on missing
  artifacts instead of returning early.
- TypeScript: `vitest run` in `ts/`: **22 passed** (6 files); in `mcp/`: **8 passed** (2 files).
  Both `tsc --noEmit` typechecks pass.
- `cargo check --workspace --all-targets`: pass.
- Missing-artifact negative checks (two deliberate sandbox runs with a bad TETHERLINE path and with
  an empty Phoenix cache): each **0 passed, 1 failed, exit 101**, with an explicit panic naming the
  missing artifacts. The backend suite also failed explicitly against an empty Phoenix cache
  (**0 passed, 1 failed, exit 101**). This proves the tests cannot silently succeed when artifacts
  are absent.
- Formatting/Clippy for the audited crates: `cargo fmt -p tetherline-sandbox -p tetherline-litesvm
  -- --check` and `cargo clippy -p tetherline-sandbox -p tetherline-litesvm --all-targets
  --no-deps -- -D warnings` pass.
- Workspace-wide checks still report pre-existing issues in untouched interface code:
  `cargo fmt --all -- --check` wants an import reorder in `interface/examples/vectors.rs`, and
  `cargo clippy --workspace --all-targets -- -D warnings` flags
  `manual_saturating_arithmetic` in `interface/src/bounds.rs`. Neither was introduced or modified
  by this audit; the on-chain-adjacent interface was intentionally left untouched.
- Live smoke test: `/health`, `/session`, `/simulate`, `/place`, `/pause`, `/resume`, `/close` all
  succeeded; all four SBF SHA-256 values matched the pinned provenance table; a 64-hex-character
  random session ID was issued; and `SANDBOX_BIND=0.0.0.0:0` was refused at startup.

No test in the sandbox or backend suites is marked `#[ignore]`; both report **0 ignored**. There
are no optional tests that can silently return success: missing artifacts fail with an explicit
panic naming the missing file. The TypeScript suites also reported no skipped tests.

An earlier run also exposed a request-encoding mismatch (decimal-string quantities were rejected);
that was fixed by accepting both JSON numbers and decimal strings.

## Limitations

- The Next.js judge terminal is not built; this is its backend contract.
- The service has no authentication, users, or per-IP rate limiting. Public deployment **requires**
  an authenticated reverse proxy with per-IP rate limiting; do not enable public hosting directly.
- Session IDs are bearer capabilities. Treat them as secrets: send them only in `x-session-id` and
  keep them out of URLs and logs.
- Reset is capped per session, but a client can still create a new session after the old one
  expires or closes. Global/per-IP session-creation limits belong at the reverse proxy.
- The sandbox proves program behavior against deployed protocol binaries, not mainnet execution.
  It is not a substitute for the non-U.S. mainnet deployment described in `LIVE-APP.md`.
- Each session is a single market (BTC) with the fixture's fixed collateral and orderbook.
