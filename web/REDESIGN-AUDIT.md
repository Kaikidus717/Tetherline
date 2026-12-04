# TETHERLINE frontend redesign — inspection and implementation record

Date: 2026-12-03. Frontend-only work; the Rust sandbox, on-chain program, API contract, SDK and
MCP implementation were not changed.

## Final UI pass — navigation and semantics

This pass supersedes the first composition attempt:

- Removed the desktop sidebar, the 224px offset, the mobile drawer and the hamburger.
- Desktop now uses horizontal top navigation with five text-only links and zero navigation icons.
- Mobile now uses a fixed bottom bar with five icon-only links and no visible route labels.
- Command Center now has one operational identity band, a dominant free-collateral posture, a
  selective constraint overview, an alerts/authority/margin rail, and full-width execution activity.
- Risk & Mandates now uses a compact identity strip, a grouped constraint map, explicit
  unconfigured/unavailable states, remaining-slot expiry, and an unclamped shared-scale price
  corridor.
- Execution Terminal now uses a two-region workspace (ticket + authority/assessment) instead of
  three narrow columns; the guide collapses on mobile.
- History uses a mobile record list with a scroll-to-inspector flow instead of a forced 760px table.
- Margin observations are snapshot at one read, point-to-point at two or three, and charted only at
  four or more; duplicate series are omitted.
- All authoritative quantities remain decimal strings/BigInt. `Number` is used only for bounded
  chart geometry via `safeChartNumber`; unsafe values fall back to an exact table.
- Mandate life is shown as remaining slots, not currentSlot/expiresAtSlot as a percentage.
- Off-corridor price markers are plotted at their actual position, not clamped to the bound.
- Test evidence is a historical count list with date/commit provenance, not a chart or live CI.

## Phase 0 — current structure

- Five routes: `/`, `/execution`, `/risk`, `/history`, `/infrastructure`.
- Shell: fixed 240px sidebar, compact top bar, five route pages.
- Data: TanStack Query over the exact Zod schemas; Zustand session and in-memory history stores.
- One same-origin proxy at `/api/sandbox/[...path]` to server-only `SANDBOX_API_URL`.
- Real session lifecycle: create, close, reset, pause, resume, simulate, place. Session IDs stay in
  memory and in the `x-session-id` header only.

## Phase 0 — visual problems found

1. Nearly every block was the same bordered card, so hierarchy came from boxes, not composition.
2. Repeated 9–10px uppercase labels with wide tracking made the interface feel templated and hard
   to read.
3. The Command Center's two-column grid stranded the right column with large empty areas; the
   screen looked unfinished at 1440px.
4. The risk visualization was an almost invisible 1%-width bar. It did not communicate risk.
5. The Execution Terminal used three equal cards plus a very long evidence card. PRE/POST was a
   text table; the signature execution boundary was not visual.
6. The Risk page repeated Command Center cards. `constraint-matrix.tsx` contained a stub
   `buildRows()` that returned `[]` and was unused.
7. History put the detail below a wide table instead of presenting an audit tape with an inspector.
8. Infrastructure was card-shaped rather than manifest-shaped.
9. The root route crashed at runtime: `limits?.mandate.maxOrdersTotal` dereferenced the query
   result object, not `limits.data`. This was fixed during the redesign.
10. Several dead components (`agent-status-card`, `system-status`, `system-overview`,
    `execution-activity`, `metric-card`, `utilization-bar`, `ledger-metric`) were unused.

## Phase 0 — data available by page

- **Command Center**: health, session, active mandate, margin, position, browser-session records.
- **Execution**: session/mandate, order form, simulation/commit responses, PRE/POST margin,
  preview position, fill, refusal, logs, state comparison.
- **Risk**: full mandate, current slot/expiry, margin, position, health.
- **History**: actual order responses from this browser tab, sanitized of session IDs.
- **Infrastructure**: health, versions, fixture metadata, four artifact hashes, static test counts.

## Missing data that blocks visualizations

- Account equity and portfolio PnL history: not exposed.
- Liquidation price: not exposed.
- Order-book depth: no endpoint and no genuine Phoenix depth data in the response.
- Server-side execution history: not exposed; history is in-memory.
- Mandate mutation: no update endpoint; configuration stays read-only.
- Historical account time series: only session-local observations from repeated genuine reads.

These omissions are stated in the interface and are not replaced with fabricated data.

## Direction implemented

**The execution boundary.** PRE and POST are drawn on opposite sides of a one-pixel tether line.
Panels are flat instruments with ruled headers; tables are ledgers; state always pairs color with a
word. Instrument Sans and IBM Plex Mono replace the previous type pairing. Teal is reserved for
verified/committed/healthy state, red for rejection/breach, amber for preview/caution, blue for a
secondary data series, and purple appears once as a Solana provenance marker.

Signature visualizations:

- **Risk field and constraint ledger** — current value against configured ceiling/floor, with
  headroom, state words, and an explicit `No ceiling` state for unconfigured mandates.
- **PRE/POST change boundary** — exact PRE, POST and delta values; delta bars share a scale within
  each unit group so small changes on large balances remain visible. Rejections show the failed
  constraint from the refusal payload and separate the returned POST from the verified final
  state.
- **Price corridor** — mandate tick bounds with the fixture's bid/ask and the Hawkeye mark.
- **Margin observations** — a session-local time series from real `/margin` reads, with a data
  table and an explicit "not historical performance" label.
- **Outcome composition** — actual records only; rollback-verified is shown as a subset of
  rejected, not as a separate outcome.
- **Artifact integrity chain and provenance manifest** — four local artifacts, SHA-256 values,
  expected hashes and integrity state.

## Phase 0 — risks to existing functionality

- Do not alter hooks, schemas, proxy, store semantics or execution evidence.
- Preserve scenario switching through close/create.
- Preserve simulation/commit/rejection distinctions and every rollback field.
- Preserve responsive access to the order ticket and evidence.
- Keep `SANDBOX_API_URL` server-only and keep session IDs out of URLs, storage and logs.

## Final verification

- **Navigation**: desktop horizontal text-only nav with five links and zero icons on all five
  routes; mobile fixed bottom nav with five icon-only links, no labels and no drawer; all routes
  reachable at 320–1920px.
- **TypeScript**: `tsc --noEmit` pass.
- **Vitest**: 6 files, 19 tests passed (including large u64, unsafe chart conversion, missing
  margin/position, floor breach, and expiry boundaries).
- **Playwright**: 2 tests passed on the production build (desktop flow + mobile navigation).
- **Build**: production build pass; five routes plus proxy and icon emitted.
- **Responsive**: zero horizontal overflow at 320, 360, 390, 430, 768, 1024, 1440 and 1920.
- **Console**: final capture with no page errors, failed requests or console errors.
- **Screenshots**: ten final route captures inspected locally; screenshots are intentionally not
  committed.
- **Prior functional checks retained**: session create/close, pause/resume, simulation, committed
  execution, rejection, real rollback verification, refetch, reset, stale-session invalidation and
  reset-cap 429 behavior.

### Earlier verification (first pass)

- **TypeScript**: `node ../node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` — pass.
- **Vitest**: `node ../node_modules/vitest/vitest.mjs run` (WSL) — 4 files, 12 tests passed.
- **Production build**: `node ../node_modules/next/dist/bin/next build` — pass; `/`, `/execution`,
  `/risk`, `/history`, `/infrastructure`, `/icon.svg` and the sandbox proxy were emitted.
- **Playwright**: `PLAYWRIGHT_BASE_URL=http://127.0.0.1:3200 PLAYWRIGHT_CHANNEL=msedge
  @playwright/test test` — 2 passed (desktop judge flow 12.2s, mobile shell 1.4s).
- **Functional regression**: 8 checks passed — create, pause, resume, simulate, commit, mandate
  and position refetch, reset, close.
- **Session invalidation**: closing the session externally produced `session_not_found` on the
  next read; the guard cleared the stale in-memory session and the UI returned to the connect
  state.
- **Reset limit**: 10 resets succeeded, the 11th returned HTTP 429 `rate_limited`; the frontend
  passes the sandbox error through and does not bypass the cap.
- **Responsive**: 320, 390, 768, 1024 and 1920px across all five routes — zero horizontal overflow;
  the mobile drawer opens and navigates.
- **Browser console**: the final production capture reported no failed requests, no page errors
  and no console errors.
- **Screenshots**: `docs/screenshots/` now contains the final desktop states plus a 390px
  Command Center.

The repository-root `pnpm check` was not used because this checkout's `web/node_modules/.bin`
links are absent. The equivalent web checks above were run directly; no frontend check failed.

## Known limitations carried forward

- Account equity, portfolio PnL history, liquidation price and order-book depth are not exposed by
  the sandbox, so they are not visualized.
- Execution history is in-memory and browser-tab scoped.
- Mandate configuration is read-only because there is no update-mandate endpoint.
- The interface is a local LiteSVM simulation and never claims to be live Phoenix trading.
