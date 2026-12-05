# TETHERLINE sandbox service

Status: **implemented, deployed and tested** (`sandbox/`). This document covers the judge-facing LiteSVM HTTP service, its authentication/rate-limit boundary, the idempotent commit contract and the execution-safety guarantees the Next.js terminal and MCP adapter rely on.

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
| `POST /place` | execute one `guarded_order` and commit state; requires `Idempotency-Key` |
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

**Post-CPI is verified, not asserted.** For a `risk_breach` rejection the ordered transaction logs
show Phoenix `Place Market Order` (index 8), the fill confirmation
`Successfully added position to selected trader` (11), a second Hawkeye margin read (21), then
`TETHERLINE_MAINTENANCE_CAP` (25) and the 6027 revert (28). The regression test
`risk_breach_order_rolls_back_atomically` asserts that ordering and the `0x178b` failure. A live
response is preserved in [`evidence/cpi-proof/`](evidence/cpi-proof/README.md).

### Idempotent commits (`Idempotency-Key`)

A committing request can succeed while its HTTP response is lost. `/place` therefore **requires**
an `Idempotency-Key` header carrying one stable operation id per intended order (8-128 printable
ASCII characters; the frontend and MCP adapter generate a UUID once per order).

Each session owns an in-memory operation ledger:

1. The first submission with an id reserves it (state `pending`) before execution.
2. The authoritative result — committed or rejected — is stored against the id. Retrying the same
   id with the same normalized order returns that stored response verbatim, without executing and
   without consuming the per-session place budget.
3. Reusing an id with a different order payload returns `409 idempotency_conflict`.
4. Duplicate requests with the same id cannot execute twice: commands are serialized by the
   session worker, and a `pending` id returns `409 operation_in_progress` rather than guessing.
5. Simulation never touches the ledger.
6. `/reset` clears the ledger because the VM is rebuilt; the place/simulate budgets deliberately
   survive the reset.
7. `/close` (or TTL expiry, or a Render restart) destroys the session and its ledger together.
8. Retention is bounded by `SANDBOX_IDEMPOTENCY_CAPACITY` (default 256 entries per session, oldest
   evicted first). Do not reuse an operation id beyond that window.

This is exactly-once **within one live session**. It is not durable exactly-once across process
restarts: after a restart the session id is unknown and is reported as `session_not_found` /
`session_expired`, never silently recreated and replayed.

Tests: `mod idempotency` in `sandbox/tests/api.rs` covers first execution, replay after a lost
response (`ordersUsed` increases exactly once), concurrent duplicates, conflicting payloads,
rejected rollback replay, simulation isolation, bounded eviction, reset clearing and expired
sessions.


## Authentication, rate limiting and CORS

The Render service is publicly reachable; the Vercel proxy is not an authentication boundary on
its own. Both sides therefore share a server-only secret, `SANDBOX_AUTH_TOKEN`:

- Rust: every route except `GET /health` and CORS preflights requires
  `Authorization: Bearer <SANDBOX_AUTH_TOKEN>`. Comparison is constant-time; missing/malformed/
  wrong credentials return `401 {"error":{"code":"unauthorized"}}` without echoing the supplied
  value. `/health` stays public, read-only and limited to readiness/diagnosis data.
- Startup: a non-loopback bind requires `SANDBOX_ALLOW_PUBLIC_BIND=1` **and** a configured token.
  A public bind without the token refuses to start. Loopback development may run without it and
  logs a development-only warning.
- Vercel: `web/app/api/sandbox/[...path]/route.ts` reads `SANDBOX_AUTH_TOKEN` only on the server,
  injects the bearer header on every upstream request, never forwards a browser-supplied
  `authorization` header, and fails safely (`503 sandbox_auth_unconfigured`) for non-health calls
  when the secret is absent while pointing at a non-loopback sandbox. The secret is never sent to
  the browser and never appears in API responses or logs.

Rate limiting is a fixed one-minute window, applied after authentication, per client and per class:
`SANDBOX_RATE_CREATE_PER_MIN` (default 6 sessions), `SANDBOX_RATE_SIMULATE_PER_MIN` (60),
`SANDBOX_RATE_PLACE_PER_MIN` (30) and `SANDBOX_RATE_RESET_PER_MIN` (10). Exceeding a limit returns
`429 rate_limited` with `Retry-After: 60`. The per-session budgets (`SANDBOX_MAX_*`) still apply on
top and survive `/reset`.

Client identity: the Vercel proxy derives the address from `x-vercel-forwarded-for`, then
`x-real-ip`, then the last hop of `x-forwarded-for`, and rewrites `x-forwarded-for` upstream. Rust
trusts that header only after service authentication succeeded; direct unauthenticated callers are
keyed by their socket peer address instead.

**Actual guarantee:** these counters live in one process. They protect a single Render instance
from a single client; they are **not** distributed or shared across instances, and a process
restart resets them. Volumetric/DoS protection and multi-instance quotas require hosting-level
controls or shared storage (for example Redis) that this repository does not provision.

CORS: the permissive layer has been removed. If `SANDBOX_ALLOWED_ORIGINS` is set (comma-separated),
exactly those origins are allowed for `GET`/`POST` with the content-type, authorization,
`x-session-id` and `idempotency-key` headers. Unset means no CORS headers at all; browser traffic
is same-origin through the Vercel proxy, so production does not need CORS.

Tests: `mod security` in `sandbox/tests/api.rs` (no token, wrong token, valid token, public
health, 429 + Retry-After, allowed/rejected origins) plus the live
`tools/verify-auth.sh` script (public-bind refusal, authenticated and unauthenticated requests,
place without an idempotency key).


## Timeouts and cold starts

| Layer | Limit | Notes |
|---|---|---|
| Browser (`web/lib/api/client.ts`) | 65 s per attempt; one jittered retry for safe GETs | mutations are never retried; an ambiguous commit reconciles with its operation id |
| Vercel route (`maxDuration`) | 120 s | below the 300 s Hobby ceiling |
| Vercel upstream fetch | 100 s | covers a ~60 s Render cold boot and still returns a structured error |
| MCP adapter | 5 s readiness probe; 20 s reads (2 attempts, full jitter); 45 s writes (no retry) | `TETHERLINE_SANDBOX_TIMEOUT_MS` caps per-request time |
| Rust session setup / response | 120 s each | server-side; a committed operation stays authoritative even if the HTTP caller aborts |

Render free instances spin down after **15 minutes without inbound traffic** and take **about a
minute** to wake (Render's documented behavior). The adapter probes `/health` for 5 s before any
session call: a cold host returns `sandbox_warming` with `retryAfterMs: 30000` in a few seconds
instead of hanging past an MCP client's ~60 s request timeout. Safe GETs retry once with bounded
full-jitter backoff (AWS guidance); mutating requests are **never** retried automatically. A lost
write becomes `outcome_unknown` and must be reconciled with the same `operationId`, which the
ledger replays instead of executing twice. The UI polls health, shows an explicit warming state,
and keeps session creation/trading disabled until `executionReady === true`. Health GETs are safe
to retry; a browser abort does not cancel a server-side execution, so reconciliation is the only
safe recovery for an ambiguous commit.

## Startup and memory behavior

- Startup resolves and hashes the four artifacts, then builds exactly one probe VM when provenance
  is valid, then binds. A degraded process skips the probe and serves diagnosis-only `/health`.
- Each session owns one OS thread and one LiteSVM harness. `/reset` builds a replacement harness
  before dropping the old one, so peak memory briefly covers two harnesses for that session. This
  is deliberate: if the rebuild fails, the session keeps the previously working VM. It was not
  changed in this pass because a safe in-place rebuild would risk the demo; it is documented here
  instead of being optimized speculatively.
- Session/thread state is in-memory only. A Render restart destroys sessions, their operation
  ledgers and all rate-limit counters.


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
| `SANDBOX_ALLOW_PUBLIC_BIND` | unset | `1` permits a non-loopback bind; requires `SANDBOX_AUTH_TOKEN` |
| `SANDBOX_AUTH_TOKEN` | unset | server-to-server bearer secret; required for any non-loopback bind |
| `SANDBOX_ALLOWED_ORIGINS` | unset | comma-separated CORS allowlist; unset means no CORS headers |
| `SANDBOX_RATE_CREATE_PER_MIN` | `6` | fixed-window session creations per client per minute |
| `SANDBOX_RATE_SIMULATE_PER_MIN` | `60` | fixed-window simulations per client per minute |
| `SANDBOX_RATE_PLACE_PER_MIN` | `30` | fixed-window commits per client per minute |
| `SANDBOX_RATE_RESET_PER_MIN` | `10` | fixed-window resets per client per minute |
| `SANDBOX_IDEMPOTENCY_CAPACITY` | `256` | bounded operation-ledger entries per session |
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

- Default bind is loopback. A non-loopback `SANDBOX_BIND` requires
  `SANDBOX_ALLOW_PUBLIC_BIND=1` **and** a configured `SANDBOX_AUTH_TOKEN`; the process refuses to
  start otherwise. Every non-health route then requires `Authorization: Bearer <token>`
  (constant-time comparison, structured 401). See "Authentication, rate limiting and CORS".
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
- CORS is explicit: only `SANDBOX_ALLOWED_ORIGINS` origins are allowed, with no wildcard and no
  credentials. Unset means the service emits no CORS headers; browser traffic goes through the
  same-origin Vercel proxy.
- Rate limiting is per-process fixed-window per client and class (see above). It is not
  distributed; a restart resets counters. Volumetric DoS protection must come from the hosting
  platform.
- No private keys, no user signer, no RPC, no live venue, and no funds exist in the sandbox.

## Validation (2026-12-04 final reliability pass)

Run on WSL2 Ubuntu against the pinned artifacts. Every command below was executed; nothing was
skipped. The older audit below is retained as historical evidence.

- `sha256sum sandbox/artifacts/*.so`: all four match the pinned values in this document.
- `cargo fmt -p tetherline-sandbox -- --check`: pass.
- `cargo test -p tetherline-sandbox --lib`: **19 passed, 0 failed, 0 ignored** (auth, provenance,
  idempotency ledger, session IDs, outcome reporting).
- `cargo test -p tetherline-sandbox --test api -- --test-threads=1`: **28 passed, 0 failed,
  0 ignored** (69.83 s). Adds authentication (no/wrong/valid token, public health), CORS
  allow/reject, 429 + `Retry-After`, provenance refusal and the full idempotency module to the
  previous session/fill/rollback/reset/concurrency matrix.
- `cargo test -p tetherline-litesvm --test backend -- --test-threads=1`: **14 passed, 0 failed,
  0 ignored** (23.25 s) using the committed SBF artifacts, no toolchain rebuild required.
- `bash tools/verify-auth.sh`: **10 passed, 0 failed**. Public bind without a secret refuses to
  start and names the missing variable; `/health` is public; missing/wrong bearer tokens get 401;
  a valid token creates a session and reads limits; unauthenticated `/limits` and `/place` get
  401; an authenticated `/place` without `Idempotency-Key` gets 400.
- Web: `tsc --noEmit` pass; `vitest run`: **39 passed** (9 files), including the readiness gate,
  proxy authorization injection/strip, and operation-id/reconcile tests; `next build` pass
  (9 routes), and `grep` finds **0** client-bundle references to `SANDBOX_AUTH_TOKEN`
  (the server proxy module contains it, as required).
- MCP: `tsc` (both configs) pass; `build:sandbox` pass; `vitest run`: **8 passed**.
- `node mcp/tests/sandbox-smoke.mjs`: **17/17 checks** against the live sandbox, including
  replay of the same operation id with `ordersUsed` still 1.
- `node mcp/tests/attach-e2e.mjs`: **26/26 checks** — frontend-created session, independent MCP
  attach (no invented preset), read/simulate/execute, exactly one commit after replay, risk-breach
  rollback proof, cross-session reset/close isolation.
- Playwright (`web/e2e`): **2/2 passed** — desktop judge flow (readiness gate, simulate, commit,
  atomic rollback, history, infrastructure) and the 390/768 px shell with no horizontal overflow.
- GitHub Actions (`ci`, run
  [47397739957](https://github.com/Kaikidus717/Tetherline/actions/runs/47397739957), SHA
  `0923146`): **completed success** — the `rust`, `typescript` and `integration` jobs all passed,
  including the 14-test backend matrix, live auth checks, MCP smoke/attach E2E and Playwright
  against a live sandbox. A documentation-only commit after this run does not change test code.

### Cold-start reliability pass (2026-12-04, deployed)

- The MCP adapter now probes `/health` for 5 s before session calls and returns
  `sandbox_warming` + `retryAfterMs` instead of hanging past a client's ~60 s timeout. Safe GETs
  retry twice with full-jitter backoff; POSTs are never auto-retried and return `outcome_unknown`
  with a same-`operationId` reconciliation instruction. The web client mirrors the read policy,
  shows an explicit warming state, and keeps mutations single-shot. The Vercel proxy budget is
  120 s (100 s upstream; Hobby permits 300 s).
- Rust: sandbox unit **19/19**, API **28/28**, real-venue backend **14/14**.
- TypeScript: web **43/43** (10 files), MCP **14/14** (3 files), SDK **22/22**; web production
  build passes.
- Hosted at commit `d49c5ff`: MCP smoke **17/17**, frontend→MCP attach E2E **26/26**, Playwright
  **2/2**, independent external-agent run **16/16** and a real LLM agent
  (`deepseek/deepseek-v4.1-flash-1017` via NanoGPT) **18/18** (reports and raw transcripts under
  `docs/evidence/`).
- Post-CPI proof: the risk-breach regression test asserts the Phoenix CPI/fill logs precede
  `TETHERLINE_MAINTENANCE_CAP` and the `0x178b` revert; the live response is preserved in
  `docs/evidence/cpi-proof/`.
- Live auth boundary: direct unauthenticated `POST /session` → **401**; the same call through the
  Vercel proxy with a bogus browser `Authorization` → **200** (the server secret is injected); 23
  production client assets scanned, **0** secret leaks.
- GitHub Actions run
  [47416496184](https://github.com/Kaikidus717/Tetherline/actions/runs/47416496184) for
  `d49c5ff`: **completed success**.
- Current production build (UI freeze): `main` **`76da0b7`**, runtime/UI **`b191a74`**; Vercel
  `tetherline-iq5hstnkc`, Render `dep-dc9sg649`; CI
  [47498144054](https://github.com/Kaikidus717/Tetherline/actions/runs/47498144054) — success; web
  **57/57**, Playwright **8/8**. The `d49c5ff` entries above are historical sandbox/adapter
  evidence, not the current UI build.

- Full reproduction pack: [`EVIDENCE.md`](EVIDENCE.md).


## Validation (2026-12-03 security/test audit, historical)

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

- The Next.js terminal is deployed; this document describes the contract it uses.
- Authentication uses one shared service secret (`SANDBOX_AUTH_TOKEN`). It is not per-user; anyone
  holding it can call every route. Rotate it by updating both Render and Vercel together.
- Session IDs are bearer capabilities. Treat them as secrets: send them only in `x-session-id` and
  keep them out of URLs and logs.
- Session creation is rate-limited in-process per client. A client can still create a new session
  after the old one expires or closes (within the per-minute limit).
- The sandbox proves program behavior against deployed protocol binaries, not mainnet execution.
  It is not a substitute for the non-U.S. mainnet deployment described in `LIVE-APP.md`.
- Each session is a single market (BTC) with the fixture's fixed collateral and orderbook.
- The idempotency ledger is in-memory and session-scoped. A Render restart destroys the session
  and its ledger; this is not durable exactly-once across restarts, and a missing session is
  reported rather than recreated.
- Rate limits are single-process fixed windows. They are not distributed across instances, reset
  on restart, and do not provide volumetric DoS protection; that requires hosting-level controls.
- Render free-tier cold starts (~50 s) can make the first request slow. The UI disables mutating
  actions until health is ready, and an ambiguous commit must be reconciled with its original
  operation id.
