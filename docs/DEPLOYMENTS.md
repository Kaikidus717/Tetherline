# TETHERLINE deployments

## Devnet (2026-12-03)

| Field | Value |
|---|---|
| Cluster | `devnet` (`https://api.devnet.solana.com`) |
| Program ID | `D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf` |
| Program account | https://solscan.io/account/D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf?cluster=devnet |
| ProgramData address | `4VnBo93js3fUwEznpeLMRnAem6GoaVepZPdGasoNJk2k` |
| ProgramData account | https://solscan.io/account/4VnBo93js3fUwEznpeLMRnAem6GoaVepZPdGasoNJk2k?cluster=devnet |
| Upgrade authority | `D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf` |
| Program data length | `119,128` bytes (`0x1d158`) |
| Deploy signature | `3yvUtfQGLPFeNKW1fkfyJ2hk2j4oypMbTCgFrGNDCCS9dPy8cN8siZVwfzCXNLuKFioNUKRaGmKngzxu6gaLnooB` |
| Deploy slot / block time | `529004079` / `2026-12-03T03:08:29-08:00` (finalized) |
| Deploy tx | https://solscan.io/tx/3yvUtfQGLPFeNKW1fkfyJ2hk2j4oypMbTCgFrGNDCCS9dPy8cN8siZVwfzCXNLuKFioNUKRaGmKngzxu6gaLnooB?cluster=devnet |
| Authority signature | `4h2pD3Zje1rfSvtK8QU5j26mWvZV88YCq6km4L13PDNtb9hGbjZCnZXRrj3pc33ZTgCWkEbU97C1dFFos1jdhaH8` |
| Authority slot / block time | `529004336` / `2026-12-03T03:09:30-08:00` (finalized) |
| Upgrade smoke test (same bytes) | `2YXftV7TdqtVAZNPESNfkSct81VxX6GzXcCu6XgdDWr68GkZziw2Ye4CK52GphB2SpvdgZ9RVJrmreJCjibgX7j5` (slot `529005141`) |
| Authority tx | https://solscan.io/tx/4h2pD3Zje1rfSvtK8QU5j26mWvZV88YCq6km4L13PDNtb9hGbjZCnZXRrj3pc33ZTgCWkEbU97C1dFFos1jdhaH8?cluster=devnet |
| Local SBF artifact | `$HOME/tetherline-sbf-target/deploy/tetherline_program.so` |
| SHA-256 (local build) | `2775913b70d0d56b91cb5686012410e67f3953cf893bc1c31430c38a537e7d1f` |
| SHA-256 (on-chain dump) | `2775913b70d0d56b91cb5686012410e67f3953cf893bc1c31430c38a537e7d1f` |
| Payer for deploy | `8iY6CPnv5TPLkdykzPxWB9Sm9Z4dsNfUAzXL3mSMMHa4` (WSL CLI wallet, devnet only) |

### Raw verification

```text
Program Id: D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf
Owner: BPFLoaderUpgradeab1e11111111111111111111111
ProgramData Address: 4VnBo93js3fUwEznpeLMRnAem6GoaVepZPdGasoNJk2k
Authority: D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf
Last Deployed In Slot: 529005141
Data Length: 119128 (0x1d158) bytes
Balance: 0.307200075 SOL

2775913b70d0d56b91cb5686012410e67f3953cf893bc1c31430c38a537e7d1f  tetherline_program.so
2775913b70d0d56b91cb5686012410e67f3953cf893bc1c31430c38a537e7d1f  /tmp/tetherline-devnet-dump.so
```

The initial deploy was at slot `529004079`; the reproducible upgrade smoke test re-deployed the
same bytes at slot `529005141`. `Executable: true` on the program account. The finalized deploy
transaction log contains `Deployed program D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf`.

### solana-verify

`solana-verify 0.5.2` was installed from the official Linux release (asset SHA-256
`b9d5ccce9634dc14269cab3e7a58649bc141b3306e7735a94478c936341f211f`). The local executable and
the deployed devnet program hash identically:

| Check | Hash |
|---|---|
| `solana-verify get-executable-hash tetherline_program.so` | `2b83c80ad7e2d2b1d08b8b35ff5b454d0f76b28a42ec9c21a24a24c73113d324` |
| `solana-verify get-program-hash -u devnet D9Cd…` | `2b83c80ad7e2d2b1d08b8b35ff5b454d0f76b28a42ec9c21a24a24c73113d324` |

`solana-verify build --arch v3 --library-name tetherline_program` rebuilt the exact deployed
artifact (raw SHA-256 `2775913b70d0d56b91cb5686012410e67f3953cf893bc1c31430c38a537e7d1f`,
executable hash `2b83c80ad7e2d2b1d08b8b35ff5b454d0f76b28a42ec9c21a24a24c73113d324`) in ~1
minute with a warm image cache. The rebuild prints the same hash (`MATCH` when the two are
compared). The CLI default `--arch v0` produces a different artifact and is not used. No
`verify-from-repo` / OtterSec PDA attestation is posted because this repository has no public
remote.

### Toolchain

| Component | Version |
|---|---|
| OS | WSL2 Ubuntu |
| `solana-cli` | 4.3.0 (Agave) |
| `cargo-build-sbf` | 4.4.0 |
| platform-tools | v1.57 |
| `rustc` (SBF) | 1.95.0 |
| Host `cargo` | 1.100.0 |

### Reproduce

```bash
cd /path/to/Tetherline

# One-time program keypair (only if .keys/tetherline-keypair.json is absent)
solana-keygen new --no-bip39-passphrase --silent --force -o .keys/tetherline-keypair.json
solana-keygen pubkey .keys/tetherline-keypair.json   # D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf

# Preflight
solana --version
cargo-build-sbf --version
solana balance "$HOME/.config/solana/id.json" --url devnet

# Build and fresh deploy (payer = ~/.config/solana/id.json)
CARGO_TARGET_DIR="$HOME/tetherline-sbf-target" \
  cargo build-sbf --manifest-path programs/tetherline/Cargo.toml
solana program deploy "$HOME/tetherline-sbf-target/deploy/tetherline_program.so" \
  --program-id .keys/tetherline-keypair.json --url devnet \
  --keypair "$HOME/.config/solana/id.json"

# Verify
solana program show D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf --url devnet
solana program dump D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf /tmp/tetherline-devnet-dump.so --url devnet
sha256sum "$HOME/tetherline-sbf-target/deploy/tetherline_program.so" /tmp/tetherline-devnet-dump.so
```

The deployed bytes are reproducible from the committed source with `cargo-build-sbf`. The upgrade
path was exercised at slot `529005141` (signature `2YXftV7T…`): same SHA-256, authority unchanged.
Upgrades separate the fee payer (a funded system account) from the upgrade authority (the program
keypair), because the program-ID account is loader-owned and cannot pay fees:

```bash
solana program deploy "$HOME/tetherline-sbf-target/deploy/tetherline_program.so" \
  --program-id D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf --url devnet \
  --keypair "$HOME/.config/solana/id.json" \
  --upgrade-authority .keys/tetherline-keypair.json
```

### Mainnet cost and policy

There is no rent-free mainnet deployment. A Solana program needs a rent-exempt programdata
account and a small program account; the buffer used during deploy also needs temporary funding.
Measured with the repo's toolchain (`solana rent` on 2026-12-03):

| Account | Size | Rent-exempt minimum |
|---|---|---|
| ProgramData | 119,128 bytes | **0.3070842 SOL** |
| Program account | 36 bytes | **0.0004223 SOL** |
| Total | | **≈0.3075 SOL** plus buffer/fees |

The rent-exempt deposit is recoverable by closing the program (`solana program close`), but it
must be paid up front. Mainnet has no faucet, and the funded WSL payer
(`8iY6CPnv5TPLkdykzPxWB9Sm9Z4dsNfUAzXL3mSMMHa4`) holds **0 SOL on mainnet**. No mainnet deployment
was attempted: the program is unaudited, Phoenix is not available in the U.S., and any mainnet
deployment must be hosted and run outside the U.S. by a funded operator. A sponsor can pay the
rent-exempt deposit, but no protocol setting removes it.

If a funded, non-U.S. operator is available, deploy with the same commands against mainnet
(use the program pubkey plus `--upgrade-authority` for an upgrade):

```bash
# Fresh mainnet deploy, run outside the U.S. with a funded payer and ≥0.3075 SOL.
solana program deploy "$HOME/tetherline-sbf-target/deploy/tetherline_program.so" \
  --program-id .keys/tetherline-keypair.json \
  --url https://api.mainnet-beta.solana.com \
  --keypair /absolute/path/to/funded-mainnet.json
```

Do not run this from the U.S., and do not deploy unaudited code with meaningful funds.

### Scope and limitations

- **This is a program deployment only.** Phoenix Eternal
  (`EtrnLzgbS7nMMy5fbD42kXiUzGg8XQzJ972Xtk1cjWih`) and Hawkeye
  (`RiSeVw3ZjNfsaXPRb4mgaqYaEEt41pNNJoDvVh7pgQj`) return `AccountNotFound` on devnet.
  `open_mandate` requires a Phoenix-owned trader account, so no mandate can be opened and no
  live order can execute on devnet.
- **No mainnet deployment.** Phoenix is not available in the U.S.; any mainnet deployment must
  be hosted and run outside the U.S. No mainnet program ID, signature, or Solscan link exists.
- **Not a verifiable-build attestation.** The provenance proof here is a reproducible local
  build whose SHA-256 matches `solana program dump` of the on-chain programdata. No
  `solana-verify` PDA attestation has been posted.
- **Upgrade authority is not revoked.** The devnet authority is the program keypair
  `.keys/tetherline-keypair.json` (gitignored). For any mainnet deploy, move authority to a
  multisig or revoke it after the final deploy.
- **No audit.** Unaudited code; devnet only.

## Sandbox service configuration (2026-12-04 reliability pass)

No production deployment was performed in this pass, and no production environment variable was
changed. The code now requires server-to-server authentication for every sandbox route except
`GET /health`; activating it is an owner action.

### Render (sandbox service)

| Variable | Value | Notes |
|---|---|---|
| `SANDBOX_AUTH_TOKEN` | **required secret** | generate once (e.g. `openssl rand -hex 32`); never commit it |
| `SANDBOX_ALLOW_PUBLIC_BIND` | `1` | already set by the Dockerfile/Blueprint |
| `SANDBOX_ALLOWED_ORIGINS` | unset | browser traffic uses the same-origin Vercel proxy |
| `SANDBOX_RATE_CREATE_PER_MIN` | `6` (default) | per client, per process, fixed 60 s window |
| `SANDBOX_RATE_PLACE_PER_MIN` | `30` (default) | per client, per process |
| `SANDBOX_RATE_SIMULATE_PER_MIN` | `60` (default) | per client, per process |
| `SANDBOX_RATE_RESET_PER_MIN` | `10` (default) | per client, per process |
| `SANDBOX_IDEMPOTENCY_CAPACITY` | `256` (default) | bounded per-session operation ledger |

With `SANDBOX_ALLOW_PUBLIC_BIND=1`, startup now **fails closed** if `SANDBOX_AUTH_TOKEN` is absent.
Configure the secret in the Render dashboard (or a Blueprint secret) before deploying this branch.
`render.yaml` declares it with `sync: false`, so its value is never stored in Git.

### Vercel (next server)

| Variable | Value | Notes |
|---|---|---|
| `SANDBOX_API_URL` | `https://<render-service>` | unchanged |
| `SANDBOX_AUTH_TOKEN` | same secret as Render | **server-only**; never `NEXT_PUBLIC_*` |

The Next route `web/app/api/sandbox/[...path]/route.ts` reads the token at request time, injects
`Authorization: Bearer <token>` upstream, and never forwards a browser-supplied authorization
header. The token does not appear in client bundles (verified by grepping `.next/static`).

### Behaviour after a Render restart

Sessions, their idempotency ledgers, and the in-process rate-limit counters are in memory and are
lost together. A client that retries an old session id receives `session_not_found` /
`session_expired`; it is never silently recreated and replayed. Callers must start a new session
and mint new operation ids for new orders.

### Verification before/after deployment

```bash
# local, no deployment required
cargo test -p tetherline-sandbox --lib
cargo test -p tetherline-sandbox --test api -- --test-threads=1
bash tools/verify-auth.sh
```

After the owner sets the secret and deploys, `GET /health` must remain public, while
`POST /session` without the bearer token must return `401`.
