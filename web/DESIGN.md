# TETHERLINE design system

## Product truth

TETHERLINE is the execution boundary between an autonomous agent's intent and committed
Phoenix account state. The interface is a local LiteSVM operations surface, not live trading.
Simulated, committed, rejected and atomically rolled-back outcomes must never be confusable.

## Visual world: the execution boundary

The identity is built on one idea: **a tether line separates intent from state**.

- PRE and POST are two sides of one physical boundary, not two cards.
- A one-pixel boundary line, square measurement nodes and ruled ledgers recur across the product.
- Panels are flat instruments. Hierarchy comes from rules, spacing and scale, not shadows or radii.
- The layout reads as an operations desk: dense where evidence matters, quiet where it does not.

The interface deliberately avoids gradients, glow, glass, illustrations, emoji, decorative
arrows and generic three-card feature grids. If a visual element does not communicate a state,
a limit or a measurement, it is removed.

## Type

- UI: **Instrument Sans**. A grotesque with sharper counters than the common SaaS defaults.
- Data: **IBM Plex Mono** for prices, quantities, addresses, IDs, timestamps, hashes and evidence.
- Sentence case for labels. Uppercase is limited to the wordmark descriptor and a few technical
  markers (environment, PRE/POST, provenance).
- Financial values use tabular numerals. Units are always adjacent: `quote`, `base lots`, `ticks`,
  `slots`, `CU`.
- Base body text is 12–13px; secondary labels are 10–11px; page titles are 25px. No display type.

## Color

| Role | Token | Use |
|---|---|---|
| Canvas | `#0B1017` | Page background |
| Raised | `#0D141C` | Inputs, inset technical fields |
| Panel | `#111923` | Instrument surfaces |
| Panel 2 | `#16212D` | Selected rows, controls |
| Teal | `#28D9B0` | Verified success, committed, healthy, primary action |
| Red | `#FF5364` | Rejection, breach, rollback failure |
| Amber | `#FFB547` | Preview, caution, environment disclosure |
| Blue | `#075985` / `#4AA3CF` | Secondary chart series and provenance |
| Purple | `#9945FF` | One rare Solana provenance marker; never decorative |
| Text | `#F4F7FA` / `#8493A5` / `#7C8EA3` | Primary / secondary / faint |

State is never color alone: every rail, badge and alert carries a word (`Healthy`, `Near limit`,
`Breached`, `No ceiling`, `Preview`, `Committed`, `Attempted`, `Verified unchanged`).

## Surface and spacing

- Panels: 1px border, 2px radius, one background. No nested cards.
- A panel header is a 44px ruled strip. Panel bodies use 16px horizontal padding, 12px vertical.
- Controls: 3px radius, 36–44px heights. Touch targets on mobile are at least 44px.
- Spacing follows a 4px base scale. Page gutters: 16px mobile, 24px tablet, 32px desktop.
- Faint 48px measurement grids appear only behind real charts (`instrument-grid`).
- Tables are ruled ledgers (`ledger-table`), not boxed grids. Wide tables scroll horizontally.

## Navigation

- **Desktop (`md` and up)**: horizontal top navigation with the wordmark, five text-only route
  links, environment disclosure, session, agent state and sandbox status. Zero navigation icons.
  No sidebar and no 224px content offset.
- **Mobile (below `md`)**: compact top header plus a fixed bottom navigation with exactly five
  icon-only links (`layout-dashboard`, `terminal`, `shield-check`, `history`, `server`). No visible
  route labels, no hamburger, no drawer, no horizontal scrolling. Each icon link has an accessible
  name and `aria-current`; the active state also gets a top bar and restrained surface. The bar
  respects the bottom safe-area inset, and page content reserves bottom padding so controls are
  not covered at the end of the page.
- At tablet widths the text navigation remains visible; status items compact rather than collide.
- A skip link targets the main content.

## Composition by route

- **Command Center**: operational identity band → risk posture (dominant free-collateral reading,
  account readings, selective constraint overview) + alerts/authority envelope/margin observations
  rail → full-width recent execution activity. No duplicate agent/session/market panels.
- **Execution Terminal**: scenario strip → guided demonstration (collapsed on mobile) → two-region
  execution workspace (order ticket + authority/assessment) → full-width PRE/POST boundary →
  execution evidence. The order ticket is first on mobile.
- **Risk & Mandates**: compact identity strip → grouped constraint map (semantic groups in two
  columns on wide screens) with measurable-state summary → current sandbox reading. Read-only
  configuration is explained once. No mandate-life percentage.
- **Execution History**: proportionate session outcomes → in-memory disclosure → desktop ledger
  table / mobile record list → record inspector. Selecting a record scrolls to the inspector on
  mobile; filters and URL selection stay synchronized.
- **Infrastructure**: health strip → integrity chain → program information + historical test
  evidence (counts, no chart) → provenance manifest → numbered environment disclosure.

## Data visualization rules

Every chart is tied to a real API field:

| Visual | Source | Unit | Kind |
|---|---|---|---|
| Risk rails | `limits.mandate`, `margin`, `position` | orders, base lots, quote | Snapshot |
| Mandate remaining lifetime | `limits.currentSlot`, `expiresAtSlot` | slots | Snapshot distance, no percentage |
| Floor rails | `minFreeCollateralQuoteLots`, `minCollateralQuoteLots` | quote | Snapshot |
| Margin observations | repeated genuine `GET /margin` reads | quote | Session-local series; snapshot at 1 read, point-to-point at 2–3, chart only at 4+ |
| Margin relationships | `GET /margin` fields | quote | Snapshot; not additive and duplicates omitted |
| PRE/POST boundary | `OrderResponse.pre`, `post`, `postPosition`, `state` | quote, base lots | Response snapshot, exact BigInt deltas |
| Price corridor | mandate tick bounds, market defaults, Hawkeye mark | ticks | Shared scale, outside values not clamped |
| Outcome composition | in-memory order responses | records | Session-local; bar only at 4+ records |
| Artifact integrity chain | `GET /health` artifacts | SHA-256 | Snapshot |
| Test evidence | historical dated audit counts | tests | Reported evidence, no chart |

No chart is drawn when the unit or the field is missing. A rail with no configured ceiling says
`No configured ceiling`; it is not a 100% bar. A missing margin or position reading says
`Reading unavailable` or `Unavailable`; it is never substituted with zero. A configured floor with
no reading is `Reading unavailable`, not breached. A read-only simulation is never called a
rollback. An attempted POST value is never presented as final account state. An off-corridor price
marker is plotted at its actual position, not clamped onto the boundary.

## Data precision

- On-chain quantities are decimal strings; authoritative values remain `string`/`BigInt`.
- Deltas, headroom, floors, ceilings, remaining slots and comparisons use exact integer arithmetic.
- `Number` is used only for bounded chart geometry; `safeChartNumber` returns `null` above
  `Number.MAX_SAFE_INTEGER` and the chart falls back to an exact table.
- Large u64 values, negative base-lot positions, zero denominators and unreachable readings are
  covered by unit tests.

## Omissions that are intentional

- **Account equity / PnL history**: not exposed by the sandbox. Equity is explicitly unavailable.
- **Liquidation price**: not exposed. Never fabricated.
- **Order-book depth**: no depth endpoint. No bid/ask chart is drawn.
- **Historical account performance**: only session-local observations exist; they are labeled as
  observations, not history.
- **Server-persisted audit log**: history is in-memory and browser-tab scoped.
- **Mandate mutation**: no update endpoint. No fake editable form.
- **Live market feed**: the sandbox has no live Phoenix feed; labels never imply one.

## Motion

- 120–180ms opacity/transform only, for evidence appearing or a state transition.
- No pulsing, glow, count-ups, scroll reveals or hover scaling.
- `prefers-reduced-motion` is respected globally.

## Accessibility

- WCAG AA contrast for body text; muted text is used at 11px or larger.
- Semantic headings, tables, `dl` lists, `fieldset`, labels and `aria-current`.
- Visible focus rings on every interactive element.
- Chart data alternatives: visible exact values, an observation data table, accessible rail labels.
- Zero is distinct from unknown; unavailable is written as `Unavailable` or `—`, never `0`.
- Session IDs never appear in URLs, storage, analytics or logs. Record IDs may appear in the
  history query string; they are not bearer capabilities.

