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
| Text | `#F4F7FA` / `#8493A5` / `#66788B` | Primary / secondary / faint |

State is never color alone: every rail, badge and alert carries a word (`Healthy`, `Near limit`,
`Breached`, `No ceiling`, `Preview`, `Committed`, `Attempted`, `Verified unchanged`).

## Surface and spacing

- Panels: 1px border, 2px radius, one background. No nested cards.
- A panel header is a 44px ruled strip. Panel bodies use 16px horizontal padding, 12px vertical.
- Controls: 3px radius, 36–44px heights. Touch targets on mobile are at least 44px.
- Spacing follows a 4px base scale. Page gutters: 16px mobile, 24px tablet, 32px desktop.
- Faint 48px measurement grids appear only behind real charts (`instrument-grid`).
- Tables are ruled ledgers (`ledger-table`), not boxed grids. Wide tables scroll horizontally.

## Composition by route

- **Command Center**: status band → metric ribbon → risk field + delegated authority → margin
  observations + alerts/environment → execution activity. No KPI card row.
- **Execution Terminal**: scenario strip → guided sequence → three-panel cockpit (authority,
  ticket, assessment) → full-width PRE/POST boundary → execution evidence. The order ticket is
  ordered first on mobile.
- **Risk & Mandates**: identity → constraint ledger with state summary, rails and price corridor
  → live Hawkeye readings. Configuration is visibly read-only.
- **Execution History**: outcome composition → in-memory disclosure → ledger table + sticky record
  inspector. Filters stay attached to the table.
- **Infrastructure**: health strip → integrity chain → program information + static test evidence
  → provenance manifest → numbered environment disclosure.

## Data visualization rules

Every chart is tied to a real API field:

| Visual | Source | Unit | Kind |
|---|---|---|---|
| Risk rails | `limits.mandate`, `margin`, `position` | orders, base lots, quote | Snapshot |
| Mandate life rail | `limits.currentSlot`, `expiresAtSlot` | slots | Snapshot |
| Floor rails | `minFreeCollateralQuoteLots`, `minCollateralQuoteLots` | quote | Snapshot |
| Margin observations | repeated genuine `GET /margin` reads | quote | Session-local time series |
| Margin composition | `GET /margin` fields | quote | Snapshot comparison |
| PRE/POST boundary | `OrderResponse.pre`, `post`, `postPosition`, `state` | quote, base lots | Response snapshot |
| Price corridor | mandate tick bounds, market defaults, Hawkeye mark | ticks | Snapshot |
| Outcome composition | in-memory order responses | records | Session-local distribution |
| Artifact integrity chain | `GET /health` artifacts | SHA-256 | Snapshot |
| Test evidence bars | static dated audit counts | tests | Static report |

No chart is drawn when the unit or the field is missing. A rail with no configured ceiling says
`No ceiling`; it is not a 100% bar. A read-only simulation is never called a rollback. An attempted
POST value is never presented as final account state.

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

