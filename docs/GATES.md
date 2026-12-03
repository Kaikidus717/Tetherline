# TETHERLINE verification gates (V1–V7)

Run date: **2026-12-02**. All results below are from this machine, not projections.

## Environment

| Component | Version |
|---|---|
| OS | WSL2 Ubuntu (Linux 6.6.87.2-microsoft-standard-WSL2) |
| Rust | 1.100.0 host; `cargo-build-sbf` platform-tools v1.57 / rustc 1.95.0 |
| Solana CLI | 4.3.0 (Agave) |
| `cargo-build-sbf` | 4.4.0 |
| Phoenix/Rise | `phoenix-rise` / `phoenix-rise-ix` / `phoenix-rise-litesvm-test` 0.14.0 |
| LiteSVM | 0.16.0 |
| Rise reference | `Ellipsis-Labs/rise-public` commit `930d60041906c64eb388d74dfdccb1fe70138db6` (2026-12-01) |
| Phoenix program | `EtrnLzgbS7nMMy5fbD42kXiUzGg8XQzJ972Xtk1cjWih` |
| Hawkeye program | `RiSeVw3ZjNfsaXPRb4mgaqYaEEt41pNNJoDvVh7pgQj` |
| TETHERLINE program | `D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf` — deployed on **devnet** 2026-12-03; **not deployed to mainnet** |
| Devnet deploy tx | `3yvUtfQGLPFeNKW1fkfyJ2hk2j4oypMbTCgFrGNDCCS9dPy8cN8siZVwfzCXNLuKFioNUKRaGmKngzxu6gaLnooB` (slot 529004079) |
| Devnet build hash | `2775913b70d0d56b91cb5686012410e67f3953cf893bc1c31430c38a537e7d1f` (local build = on-chain dump) |

The LiteSVM harness loads the **deployed mainnet** Phoenix Eternal and Hawkeye `.so` files
(fetched once from mainnet RPC and cached) plus the local TETHERLINE SBF artifact. No devnet or
mainnet transactions are sent.

## V1 — Rise reference test (PASS)

Command (requires the reference clone at `~/rise-public`):

```bash
cd ~/rise-public/programs/example-program
export PHOENIX_MAINNET_BPF_PROGRAMS=1
export RISE_SDK_LOCALNET_REQUIRE_PROGRAMS=1
[ -f target/deploy/rise_example_program.so ] || cargo build-sbf
cargo test --test market_orders -- --nocapture
```

Evidence (unmodified `programs/example-program/tests/market_orders.rs`):

```text
test market_limit_and_cancel_flow_executes ... ok
test result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 20.70s
EXIT=0 2026-12-02T17:43:56Z
```

## V2 — delegated PDA path (PASS)

`PlaceMarketOrderDelegated` is the correct route for a PDA position authority.
`DelegateTrader` sets the trader account's position authority to the guard PDA; the guard then
signs `PlaceMarketOrderDelegated` via `invoke_signed` inside `guarded_order`.

Test: `delegated_guard_order_fills_under_limits`.

```text
TETHERLINE_OK side=0 size=5 price=100500 base_in=0 base_out=5
  quote_in=50267588 quote_out=0 pre_collateral=10000000000000
  post_collateral=9999999982412 pre_free=10000000000000 post_free=9999997232412
  pre_maint=0 post_maint=1675000 liquidatable=0 drop=17588
  risk_reducing=0 state_exception=0 orders_used=1 last_slot=200
```

`PlaceMarketOrder` is not used: it requires the trader wallet itself to sign, while the
delegated entrypoint accepts the position authority (the guard) as the signer with the same
pubkey as the permission account.

The direct-bypass test attempts `PlaceMarketOrderDelegated` with the **agent** as
`trader_wallet`/`permission_account`; Phoenix rejects it:

```text
Program EtrnLzgbS7nMMy5fbD42kXiUzGg8XQzJ972Xtk1cjWih failed: Incorrect authority provided
```

## V3 — ViewMargin/collateral-drop semantics (PASS / observed)

The 5-lot fill in V2 produced:

| Field | PRE | POST |
|---|---|---|
| `collateral_quote_lots` | 10,000,000,000,000 | 9,999,999,982,412 (drop **17,588**) |
| `free_collateral_quote_lots` | 10,000,000,000,000 | 9,999,997,232,412 |
| `maintenance_margin_quote_lots` | 0 | 1,675,000 |
| `unrealized_pnl_quote_lots` | 0 | **-250,000** |
| `effective_collateral_quote_lots` | 10,000,000,000,000 | 9,999,999,732,412 |

The 17,588 drop is the taker fee (50,267,588 × 0.00035 ≈ 17,594, rounded); the -250,000
unrealized PnL is **not** in `collateral_quote_lots` but is in
`effective_collateral_quote_lots = collateral + discounted_unrealized_pnl`.

**Conclusion:** `max_collateral_drop_quote_lots` is labeled and documented as a
**fee/realized-loss limit**. Unrealized risk is covered by the price corridor, size cap,
`is_liquidatable`, and the maintenance ceiling. The fill test asserts the identity
`effective = collateral + discounted_unrealized` so this cannot silently drift.

## V4 — atomic rollback (PASS)

Test: `v4_breaching_order_rolls_back_fill_and_counters`. The mandate opens with
`max_maintenance_margin_quote_lots = 1`; the order matches on Phoenix and then fails the POST
maintenance rule:

```text
TETHERLINE_MAINTENANCE_CAP actual=1675000 limit=1
```

Assertions after the error:

- the Phoenix trader account bytes are **identical** before and after the transaction,
- `mandate.orders_used == 0`,
- Hawkeye `position_count == 0`.

This proves the fill itself is reverted, not just TETHERLINE's counters.

## V5 — no unintended resting remainder (PASS)

`guarded_order` checks the matching-engine return data immediately after the order CPI and
returns `TETHERLINE_RESTING_REMAINDER` if `num_base_lots_posted != 0` or
`num_quote_lots_posted != 0`. Every IOC fill in the 14-test matrix reports zero posted lots
(see the `TETHERLINE_OK` log above).

## V6 — compute units and transaction size (PASS)

| Path | Measured CU | Budget |
|---|---|---|
| PRE `ViewMargin` + delegated order + POST `ViewMargin` | **108,394** | 200,000 |
| + PRE `ViewMarginForAsset` (anti-flip / net exposure) | **122,334** | 200,000 |
| `close_mandate` (DelegateTrader + close) | 22,583 | 100k–400k in tests |

The guarded-order account list is ~13 accounts (11 fixed + 1 GTI + 1 ATB); no address lookup
tables are required. The backend test harness uses a 200,000 CU limit, ~1.6× the maximum measured
(1.3× would be 159,034).

## V7 — jurisdiction and environment (PASS, scope stated)

Real-venue tests run in **LiteSVM only**, against locally loaded deployed Phoenix/Hawkeye
binaries and the official Rise fixture. TETHERLINE is deployed on **devnet** (2026-12-03) and
**not deployed to mainnet**. Phoenix Eternal and Hawkeye are not deployed on devnet
(`AccountNotFound`), so devnet cannot open a mandate or execute a live order; it is a
build/deploy proof only. Phoenix is not available in the U.S.; any mainnet deployment or live
demo must be hosted and run outside the U.S. and must not imply U.S. availability. No claim of
mainnet deployment, live trading, traction, or audit exists.

## Devnet deployment (2026-12-03)

| Field | Value |
|---|---|
| Program ID | `D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf` |
| ProgramData | `4VnBo93js3fUwEznpeLMRnAem6GoaVepZPdGasoNJk2k` |
| Upgrade authority | `D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf` |
| Deploy signature | `3yvUtfQGLPFeNKW1fkfyJ2hk2j4oypMbTCgFrGNDCCS9dPy8cN8siZVwfzCXNLuKFioNUKRaGmKngzxu6gaLnooB` |
| Deploy slot / time | `529004079` / `2026-12-03T03:08:29-08:00` (finalized) |
| Authority signature | `4h2pD3Zje1rfSvtK8QU5j26mWvZV88YCq6km4L13PDNtb9hGbjZCnZXRrj3pc33ZTgCWkEbU97C1dFFos1jdhaH8` |
| Program data length | `119,128` bytes |
| SHA-256 (local = on-chain dump) | `2775913b70d0d56b91cb5686012410e67f3953cf893bc1c31430c38a537e7d1f` |
| Upgrade smoke test | `2YXftV7TdqtVAZNPESNfkSct81VxX6GzXcCu6XgdDWr68GkZziw2Ye4CK52GphB2SpvdgZ9RVJrmreJCjibgX7j5` (slot `529005141`, same hash) |
| Solscan (program) | https://solscan.io/account/D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf?cluster=devnet |
| Solscan (deploy tx) | https://solscan.io/tx/3yvUtfQGLPFeNKW1fkfyJ2hk2j4oypMbTCgFrGNDCCS9dPy8cN8siZVwfzCXNLuKFioNUKRaGmKngzxu6gaLnooB?cluster=devnet |

Verification: the program account reports `Executable: true`; the finalized deploy log contains
`Deployed program D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf`; and
`solana program dump` of the on-chain programdata hashes identically to the locally built
`tetherline_program.so`. `solana-verify 0.5.2` also reports
`2b83c80ad7e2d2b1d08b8b35ff5b454d0f76b28a42ec9c21a24a24c73113d324` for both
`get-executable-hash tetherline_program.so` and `get-program-hash -u devnet D9Cd…`.
A deterministic SBPF v3 rebuild
(`solana-verify build --arch v3 --library-name tetherline_program`) reproduced the same hash.
Full record: [`DEPLOYMENTS.md`](DEPLOYMENTS.md).

Scope: no mainnet deployment, no live venue on devnet, no audit, no outside traction. The
upgrade authority is the local program keypair (`.keys/tetherline-keypair.json`, gitignored) and
is not revoked.

## Full backend test run

```text
running 14 tests
test anti_flip_and_net_exposure_guardrails ... ok
test close_mandate_revokes_guard_and_closes_account ... ok
test collateral_drop_limit_blocks_fee_heavy_fill_and_rolls_back ... ok
test delegated_guard_order_fills_under_limits ... ok
test direct_phoenix_bypass_is_rejected ... ok
test non_owner_cannot_update_or_close ... ok
test owner_can_rotate_agent ... ok
test pause_expiry_cooldown_and_order_cap_are_enforced ... ok
test reduce_only_mode_blocks_increases_and_allows_reductions ... ok
test risk_reducing_unwind_in_breach_is_accepted_and_increase_rejected ... ok
test size_zero_and_corridor_rules_reject_before_cpi ... ok
test v4_breaching_order_rolls_back_fill_and_counters ... ok
test wrong_agent_signer_is_rejected ... ok
test wrong_market_and_program_accounts_are_rejected ... ok

test result: ok. 14 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out
```

Plus 21 pure host tests in `interface/tests/` (rule matrix, Borsh layout 250 bytes, error codes).

## Reproduce

```bash
# Build the SBF artifact
CARGO_TARGET_DIR="$HOME/tetherline-sbf-target" \
  cargo build-sbf --manifest-path programs/tetherline/Cargo.toml

# 14 real-venue tests
export PHOENIX_MAINNET_BPF_PROGRAMS=1
export RISE_SDK_LOCALNET_REQUIRE_PROGRAMS=1
export TETHERLINE_PROGRAM_SO="$HOME/tetherline-sbf-target/deploy/tetherline_program.so"
export CARGO_TARGET_DIR="$HOME/tetherline-host-target"
cargo test -p tetherline-litesvm --test backend -- --nocapture --test-threads=1

# 21 pure host tests
cargo test -p tetherline-interface

# Devnet deployment proof (requires a funded devnet payer)
solana program deploy "$TETHERLINE_PROGRAM_SO" \
  --program-id .keys/tetherline-keypair.json --url devnet \
  --keypair "$HOME/.config/solana/id.json"
solana program show D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf --url devnet
solana program dump D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf /tmp/tetherline-devnet-dump.so --url devnet
sha256sum "$TETHERLINE_PROGRAM_SO" /tmp/tetherline-devnet-dump.so
```

The first run downloads the deployed Phoenix/Hawkeye binaries from mainnet RPC; later runs use
the cache. V1 additionally needs `~/rise-public` cloned at commit `930d600`; run the reference
test from that checkout with the environment above.

