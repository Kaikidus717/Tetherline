# TETHERLINE frontend

Institutional execution-control terminal for the local TETHERLINE LiteSVM sandbox. The UI reads
only the real sandbox API; simulations, commits, rejections and rollback proofs are rendered from
actual responses.

The interface follows the "execution boundary" design system in [DESIGN.md](./DESIGN.md). The
inspection findings and implementation record are in [REDESIGN-AUDIT.md](./REDESIGN-AUDIT.md).

## Routes

| Route | Purpose |
|---|---|
| `/` | Command Center: actual mandate, margin, exposure and session activity |
| `/execution` | Order ticket, PRE/POST risk assessment, commit/rejection evidence and rollback proof |
| `/risk` | Read-only mandate constraints and utilization |
| `/history` | In-memory execution history from actual responses |
| `/infrastructure` | Health, artifact SHA-256 provenance, static audit evidence and environment disclosure |

The Next route handler at `/api/sandbox/[...path]` is a transport-only proxy. It forwards one
allowlisted sandbox route, the `x-session-id` header and the JSON body to the server-only
`SANDBOX_API_URL`. It contains no business logic and never logs headers or session IDs.

## Run locally

Prerequisites: Node 24, pnpm 9 via corepack, and the Rust sandbox configured as described in
[`../docs/SANDBOX.md`](../docs/SANDBOX.md).

```bash
# from the repository root
corepack pnpm install

# terminal 1: local LiteSVM sandbox on 127.0.0.1:8787
tools/sandbox.sh

# terminal 2: Next.js terminal on http://127.0.0.1:3000
corepack pnpm --dir web dev
```

Configuration:

```bash
cp web/.env.example web/.env.local   # optional; defaults to http://127.0.0.1:8787
```

`SANDBOX_API_URL` is server-only. Never expose sandbox credentials or session IDs through
`NEXT_PUBLIC_*` variables.

## Verify

```bash
corepack pnpm --dir web typecheck
corepack pnpm --dir web build
```

The local Vitest and Playwright suites are maintained outside this repository snapshot.

## Security notes

- The sandbox is localhost-only. The frontend does not enable public hosting.
- Session IDs live in memory only; they are never put in URLs, persisted, or logged.
- A public deployment would require an authenticated reverse proxy with per-IP rate limiting. The
  browser talks to the same-origin proxy, not directly to an unauthenticated sandbox.
- No private keys, fixture seeds or signing material are included in the browser bundle.
- The environment is always labeled `LITESVM · LOCAL SIMULATION · NOT LIVE TRADING`.

## Logo note

There is no approved TETHERLINE logo asset in the repository or git history. The shell uses a
typographic `TETHERLINE` wordmark rather than inventing a mark. Replace
`components/layout/brand-wordmark.tsx` when the official asset is supplied.

## Known limitations

- Execution history is in-memory and lost on reload; the sandbox exposes no history endpoint.
- Account equity is not provided by the sandbox; that metric intentionally reads “Unavailable.”
- Mandate configuration is read-only because the sandbox API has no update-mandate endpoint.
- Reset budgets and the per-session reset cap are enforced by the sandbox; the UI reports 429s
  verbatim rather than bypassing them.
