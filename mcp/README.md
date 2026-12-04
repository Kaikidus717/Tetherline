# @tetherline/mcp

MCP server for **TETHERLINE** — risk-bounded Phoenix perpetual execution for AI agents.

The server exposes the on-chain mandate, Hawkeye margin/position reads, guarded-order
simulation, and (optionally) real order placement. Refusals come back as structured data with
the exact `TETHERLINE_*` rule, actual/limit numbers, and a next-step suggestion so an agent can
resize and retry.

> **Status:** built and tested with an in-memory MCP client and a fake venue client. The
> TETHERLINE program is **deployed on devnet**, but devnet has no Phoenix/Hawkeye venue, so live
> simulate/place calls still require a mainnet deployment (outside the U.S.) or a fork. Nothing
> here is audited.

## Tools

| Tool | Sends a transaction? | Purpose |
|---|---|---|
| `get_limits` | no | Read the mandate (size cap, corridor ticks, cooldown, session cap, collateral/margin limits, net exposure, flip/reduce-only flags, pause/expiry) + optional current margin |
| `get_margin` | no | Hawkeye `ViewMargin` snapshot (collateral, free, maintenance, liquidatable, unrealized PnL) |
| `get_position` | no | Hawkeye `ViewMarginForAsset` position (base lots, entry, mark, uPnL, margin) |
| `simulate_order` | no | Simulate `guarded_order` through RPC; returns accepted/PRE/POST or a structured refusal |
| `place_order` | **yes** | Real guarded order, simulated first by default; requires explicit trading enablement |

`place_order` is **disabled by default**. The operator must set `TETHERLINE_ENABLE_TRADING=1`.
With `sendRefusedDemo: true` + `skipPreflight: true` it can send a known-refused order on-chain
for a demo (the failure is atomic; position/collateral unchanged).

## Environment

Copy `mcp/.env.example` and fill it in. Never commit the keypair.

| Variable | Default | Meaning |
|---|---|---|
| `TETHERLINE_RPC_URL` | public mainnet | Dedicated RPC strongly recommended |
| `TETHERLINE_CLUSTER` | `mainnet-beta` | `mainnet-beta` or `devnet` (also sets the Solscan cluster) |
| `TETHERLINE_COMMITMENT` | `confirmed` | `confirmed` or `finalized` |
| `TETHERLINE_AGENT_KEYPAIR_PATH` | none | Solana CLI JSON keypair for the mandate's agent (fee payer + tx signer) |
| `TETHERLINE_TRADER_ACCOUNT` | none | Default trader account used when a tool omits it |
| `TETHERLINE_ENABLE_TRADING` | `0` | Must be `1` for `place_order` |
| `TETHERLINE_MCP_TRANSPORT` | `stdio` | `stdio` or `http` |
| `MCP_HOST` / `MCP_PORT` | `127.0.0.1` / `3001` | HTTP bind (localhost by default) |
| `MCP_PATH` | `/api/mcp` | Streamable HTTP endpoint |
| `TETHERLINE_AUDIT_LOG` | `.tetherline-audit.jsonl` | Append-only JSONL audit path |
| `TETHERLINE_AUDIT_DISABLE` | `0` | `1` disables the audit log |
| `TETHERLINE_PROGRAM_ID`, `TETHERLINE_PHOENIX_*`, `TETHERLINE_HAWKEYE_PROGRAM_ID`, `TETHERLINE_PERP_ASSET_MAP`, `TETHERLINE_GLOBAL_TRADER_INDEX`, `TETHERLINE_ACTIVE_TRADER_BUFFER` | canonical mainnet | Address overrides for devnet/fork deployments |

## Build and run

```bash
# repo root
corepack pnpm install
corepack pnpm build

# stdio (agent clients launch this process)
TETHERLINE_RPC_URL=https://your-rpc \
TETHERLINE_AGENT_KEYPAIR_PATH=/abs/path/agent.json \
TETHERLINE_TRADER_ACCOUNT=<trader-pubkey> \
TETHERLINE_ENABLE_TRADING=0 \
node mcp/dist/index.js

# Streamable HTTP
TETHERLINE_MCP_TRANSPORT=http MCP_PORT=3001 \
TETHERLINE_RPC_URL=https://your-rpc \
TETHERLINE_AGENT_KEYPAIR_PATH=/abs/path/agent.json \
node mcp/dist/index.js
# -> http://127.0.0.1:3001/api/mcp
```

Example MCP client entry (stdio):

```json
{
  "mcpServers": {
    "tetherline": {
      "command": "node",
      "args": ["/absolute/path/to/Tetherline/mcp/dist/index.js"],
      "env": {
        "TETHERLINE_RPC_URL": "https://your-rpc",
        "TETHERLINE_AGENT_KEYPAIR_PATH": "/absolute/path/to/agent.json",
        "TETHERLINE_TRADER_ACCOUNT": "<trader-pubkey>",
        "TETHERLINE_ENABLE_TRADING": "0"
      }
    }
  }
}
```

The HTTP transport uses the MCP SDK's stateful Streamable HTTP mode: POST initialize, then send
the `mcp-session-id` header on subsequent POST/GET/DELETE requests. `GET /health` is available.

## Structured refusal (agent-facing)

`simulate_order` / `place_order` return JSON text with a stable shape:

```json
{
  "ok": false,
  "simulation": {
    "accepted": false,
    "refusal": {
      "code": 6010,
      "name": "SizeTooLarge",
      "rule": "SIZE",
      "actual": "26",
      "limit": "25",
      "message": "SIZE actual=26 limit=25",
      "suggestion": "Reduce numBaseLots to the mandate's per-order cap."
    },
    "preMargin": { "collateralQuoteLots": "10000000000000" },
    "logs": ["Program log: TETHERLINE_SIZE actual=26 limit=25"]
  }
}
```

The agent can use `suggestion`/`actual`/`limit` to resize and retry. On acceptance, `pre`/`post`
contain the PRE/POST margin snapshots parsed from `TETHERLINE_OK`, plus `unitsConsumed`.

## Audit trail

Every tool call appends one JSON line to `TETHERLINE_AUDIT_LOG`:

```json
{"ts":"2026-12-02T...","tool":"simulate_order","args":{"side":"bid","numBaseLots":"5"},"result":{"ok":true,"...":"..."}}
```

- Secrets/private keys are redacted by key pattern; tool args never include the keypair.
- `logs` are truncated to the last 20 lines per record.
- Audit failures are logged to stderr and never block a tool call.
- The log is append-only JSONL; it is not signed and is not a cryptographic provenance proof.
  The UI/replay phase will add snapshot verification on top.

## Safety

- `place_order` is disabled unless `TETHERLINE_ENABLE_TRADING=1`; reads and simulations work
  without it.
- `place_order` simulates first by default and refuses to send a rejected order unless
  `sendRefusedDemo: true`.
- The agent keypair must be the mandate's `agent`; otherwise the program returns
  `TETHERLINE_WRONG_AGENT`.
- TETHERLINE has no instruction that withdraws or sends funds to a caller-chosen address. The
  agent can trade only through the owner's limits; it can still lose money inside those limits
  through price moves, fees and bad fills.
- Limits apply at execution time. Later price moves, funding, fees, or a stale corridor can
  still liquidate or lose money. Never claim "cannot lose funds" or "cannot get liquidated".
- Unaudited. Use small amounts. Keep little SOL in the agent wallet.
- The HTTP server binds to `127.0.0.1` by default and has no authentication. Do not expose it
  publicly without an authenticated reverse proxy / rate limiting.
- The server reads the agent keypair from a local file. Protect that file and the host.

## Tests

```bash
corepack pnpm --filter @tetherline/mcp test
```

8 tests pass:

- handlers: limits/margin reads, u64 conversion, trading-disabled refusal, enabled forwarding,
  position reads, malformed input rejection;
- in-memory MCP server: lists all five tools, serves `get_limits`, and returns the structured
  trading-disabled refusal from `place_order`.

The tests use a fake venue client; no RPC or funds are touched. The SDK's 22 unit tests cover
the exact instruction bytes, mandate layout, PDA derivation, log decoding, and max-safe-size
sampling.

## Limitations / next phase

- **Devnet only.** The program is deployed on devnet
  (`D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf`), but devnet has no Phoenix Eternal/Hawkeye
  accounts, so no mandate exists and simulate/place cannot succeed there. Live venue calls need
  a mainnet deployment (hosted and run outside the U.S.) or a local fork; defaults remain
  mainnet.
- Defaults are mainnet addresses; devnet/fork operators must override the program/Phoenix/
  Hawkeye/perp-map/GTI/ATB addresses.
- No Next.js terminal here — the terminal lives in `web/` and runs against the sandbox service;
  JSONL replay verification is still deferred.
- No KMS/HSM signer integration yet; the agent key is a local keypair file.
- The `findLargestSafeSize` helper currently lives in the SDK, not as a separate MCP tool.
- Cold-start on a `/mnt/c` WSL checkout can take ~14s because Node loads the Rise/SDK module
  graph across the Windows filesystem. A Linux-native deployment is much faster.
- Do not claim "first". The Guardrail comparison from the spec has not been independently
  verified against its code.

## Sandbox-backed adapter (`tetherline-mcp-sandbox`)

A second bin in this package connects MCP agents to the **local LiteSVM sandbox service**
(`tools/sandbox.sh`, `http://127.0.0.1:8787`) instead of a Solana RPC. No keys, no RPC, no funds:
the adapter mirrors the sandbox HTTP surface one-to-one, so an external agent can drive the full
TETHERLINE lifecycle while a human watches the `web/` terminal.

```bash
corepack pnpm --dir mcp build:sandbox        # tsc -p tsconfig.sandbox.json → dist/sandbox/
node dist/sandbox/index.js                   # stdio; TETHERLINE_MCP_TRANSPORT=http for HTTP
node tests/sandbox-smoke.mjs                 # 17/17 lifecycle checks against the live sandbox
node tests/agent-demo.mjs                    # deterministic external agent + evidence
node tests/agent-llm-demo.mjs                # real LLM agent (NANOGPT_API_KEY required)
```

Client config (Claude Desktop / Cursor / any MCP client):

```json
{
  "mcpServers": {
    "tetherline-sandbox": {
      "command": "node",
      "args": ["/absolute/path/to/Tetherline/mcp/dist/sandbox/index.js"],
      "env": {
        "TETHERLINE_SANDBOX_URL": "http://127.0.0.1:8787",
        "TETHERLINE_SESSION_ID": "<session id copied from the terminal status menu>"
      }
    }
  }
}
```

Tools: `sandbox_health`, `create_session`, `attach_session`, `current_session`, `get_limits`,
`get_margin`, `get_position`, `simulate_order`, `execute_order`, `pause_agent`, `resume_agent`,
`close_session`, `reset_sandbox`. Every session-scoped tool accepts an optional `sessionId`
override. Env: `TETHERLINE_SANDBOX_URL`, `TETHERLINE_SESSION_ID`, `TETHERLINE_PRESET`,
`TETHERLINE_SANDBOX_TIMEOUT_MS`, `TETHERLINE_MCP_TRANSPORT`, `MCP_HOST`/`MCP_PORT`/`MCP_PATH`.

`attach_session` is the demo keystone: start a session in the terminal, copy the session id from
the header status menu, give it to the agent, and the terminal observes the agent's orders —
commits and atomic rollbacks included. See the root README §"Judge flow: bring your own MCP
agent" for the full walkthrough and the 10-pass/10-fail scenario script.

### Cold starts and bounded retries

Hosted sandboxes sleep when idle. The adapter never lets that hang an agent:

- a **5 s readiness probe** runs before any session call; a cold host returns
  `{ code: "sandbox_warming", retryable: true, retryAfterMs: 30000 }` instead of blocking;
- safe GET reads retry **twice total** with full-jitter backoff on timeout / network / 5xx;
- mutating POSTs are **never retried automatically** — a lost response returns
  `{ code: "outcome_unknown", outcomeUnknown: true }` plus a `reconciliation` instruction to
  resubmit `execute_order` with the **same `operationId`** (the server replays its recorded
  result instead of executing twice);
- `sandbox_health` itself returns the warming response rather than an opaque timeout.

No LLM is required for this behavior; it is transport policy, documented in
`docs/SANDBOX.md`.


