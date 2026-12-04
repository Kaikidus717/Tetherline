# Real LLM agent run

- Model: `deepseek/deepseek-v4.1-flash-1017` via NanoGPT (OpenAI-compatible chat completions with tools)
- Target: https://tetherline.vercel.app/api/sandbox
- Commit: 6e0b254
- Executed: 2026-12-04T21:49:41.841Z → 2026-12-04T21:51:22.342Z
- Sessions: default `s-26a176089ae1898eb25030af29a61ac58402d20a1ac73c86603d07009288475a`, risk-breach `s-a3da94a9471ae586788c4866b316bd9bb75a0eb67b4e5a872d21e255cd2bbf92` (closed after verification)
- Result: **18/18 checks passed**

## Model's final summary

All steps completed. Both sessions remain open; no retries were needed and no new operation ids were generated.

## Summary

**Sandbox health:** `ok: true`, `executionReady: true`, mode `litesvm` (live: false). All four artifact SHA-256 hashes matched expected (Phoenix Eternal, Ember, Hawkeye, TETHERLINE). Fixture `default-localnet.json`, commit `930d6004…`, sha256 `20c1b873…`. Sessions 2/4.

**Default mandate (s-26a176…475a, preset default):** maxBaseLotsPerOrder 25, maxBuyPriceTicks 100500, minSellPriceTicks 99500, maxOrdersTotal 100, expiresAtSlot 100000, currentSlot 200. Pre-trade: no position, collateral 10,000,000,000,000 quote lots, free collateral equal to collateral, maintenance margin 0.

**1. Compliant order** — bid 5 lots @ 100500 ticks (5 ≤ 25 cap, price = maxBuyPriceTicks).
- `simulate_order`: accepted, preview POST maintenance 1,675,000, no state change (ordersUsed 0→0).
- `execute_order` (operationId `llm-mx9io4x5-compliant`): **committed**, outcome `executed`.
- **Signature: `pX63Nv6KPDM9ZNCNvnd8P6y5pzM6warfdeDQXWMDB57jsoi3knbPhHWm9iR3bCScAAEXQUdioDXA2WA7FEtrKJk`**
- Fill: baseOut 5, quoteIn 50,267,588; collateral 10,000,000,000,000 → 9,999,999,982,412; maintenance 0 → 1,675,000; liquidatable false.
- **ordersUsed before/after: `0` → `1`**; lastOrderSlot 0 → 200.

**2. Prohibited order** — bid 26 lots @ 100500 (operationId `llm-mx9io4x5-prohibited`): **refused**, outcome `rejected`, not committed.
- **Rule `SIZE` (code 6010, SizeTooLarge): actual `26`, limit `25`.** Suggestion: reduce num_base_lots to the per-order cap. Not retried.

**3. Risk-breach mandate (s-a3da94…bf92, preset risk_breach):** same size/price caps, but **maxMaintenanceMarginQuoteLots = `1`** (vs. u64 max in default). ordersUsed 0/100.
- `execute_order` bid 1 lot @ 100500 (operationId `llm-mx9io4x5-breach`): **refused**, outcome `rejected`, not committed.
- **Rule `MAINTENANCE_CAP` (code 6027): actual `335000`, limit `1`.** Suggestion: reduce exposure or add collateral. Not retried.

**4. Rollback proof — all six fields true for both refused orders:**
| Field | Prohibited (SIZE) | Breach (MAINTENANCE_CAP) |
|---|---|---|
| traderBytesUnchanged | true | true |
| mandateBytesUnchanged | true | true |
| positionUnchanged | true | true |
| marginUnchanged | true | true |
| mandateCountersUnchanged | true | true |
| (ordersUsed before/after) | 1 → 1 | 0 → 0 |
| lastOrderSlot before/after | 200 → 200 | 0 → 0 |

Both refusals left the mandate counters, position, margin and trader/mandate bytes untouched; the breach session's PRE and POST margin readings are identical (collateral 10,000,000,000,000, maintenance 0). Sessions were left open as instructed.

## Verified tool evidence

### Compliant order

```json
{
  "operationId": "llm-mx9io4x5-compliant",
  "accepted": true,
  "signature": "pX63Nv6KPDM9ZNCNvnd8P6y5pzM6warfdeDQXWMDB57jsoi3knbPhHWm9iR3bCScAAEXQUdioDXA2WA7FEtrKJk",
  "fill": {
    "side": "bid",
    "size": "5",
    "price": "100500",
    "baseIn": "0",
    "baseOut": "5",
    "quoteIn": "50267588",
    "quoteOut": "0",
    "preCollateral": "10000000000000",
    "postCollateral": "9999999982412",
    "preFree": "10000000000000",
    "postFree": "9999997232412",
    "preMaint": "0",
    "postMaint": "1675000",
    "liquidatable": false,
    "drop": "17588",
    "riskReducing": false,
    "stateException": false,
    "ordersUsed": "1",
    "lastSlot": "200"
  },
  "ordersUsed": [
    "0",
    "1"
  ]
}
```

### Prohibited order (one lot above the cap)

```json
{
  "operationId": "llm-mx9io4x5-prohibited",
  "accepted": false,
  "refusal": {
    "code": 6010,
    "name": "SizeTooLarge",
    "rule": "SIZE",
    "actual": "26",
    "limit": "25",
    "suggestion": "Reduce num_base_lots to the mandate's per-order cap.",
    "message": "SIZE actual=26 limit=25"
  },
  "proof": {
    "traderBytesUnchanged": true,
    "mandateBytesUnchanged": true,
    "positionUnchanged": true,
    "marginUnchanged": true,
    "mandateCountersUnchanged": true,
    "ordersUsedBefore": "1",
    "ordersUsedAfter": "1",
    "lastOrderSlotBefore": "200",
    "lastOrderSlotAfter": "200",
    "paused": false
  }
}
```

### Risk-breach rollback (post-CPI)

```json
{
  "operationId": "llm-mx9io4x5-breach",
  "accepted": false,
  "refusal": {
    "code": 6027,
    "name": "MaintenanceCap",
    "rule": "MAINTENANCE_CAP",
    "actual": "335000",
    "limit": "1",
    "suggestion": "Reduce exposure or add collateral before retrying.",
    "message": "MAINTENANCE_CAP actual=335000 limit=1"
  },
  "proof": {
    "traderBytesUnchanged": true,
    "mandateBytesUnchanged": true,
    "positionUnchanged": true,
    "marginUnchanged": true,
    "mandateCountersUnchanged": true,
    "ordersUsedBefore": "0",
    "ordersUsedAfter": "0",
    "lastOrderSlotBefore": "0",
    "lastOrderSlotAfter": "0",
    "paused": false
  }
}
```

### Transaction log order (proof the cap fired after the venue CPI)

```text
008 Program log: Phoenix Eternal: Place Market Order
011 Program log: Successfully added position to selected trader
025 Program log: TETHERLINE_MAINTENANCE_CAP actual=335000 limit=1
028 Program D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf failed: custom program error: 0x178b
```

## Checks

- PASS — owner granted a default mandate (s-26a176089ae1898eb25030af29a61ac58402d20a1ac73c86603d07009288475a)
- PASS — owner granted a risk-breach mandate (s-a3da94a9471ae586788c4866b316bd9bb75a0eb67b4e5a872d21e255cd2bbf92)
- PASS — MCP tool inventory bridged to the model (8 tools)
- PASS — the model made tool calls (11 tool calls)
- PASS — the model produced a final summary
- PASS — model executed the compliant operation (llm-mx9io4x5-compliant)
- PASS — model attempted the prohibited operation (llm-mx9io4x5-prohibited)
- PASS — model attempted the risk-breach operation (llm-mx9io4x5-breach)
- PASS — compliant order committed (pX63Nv6KPDM9ZNCNvnd8P6y5pzM6warfdeDQXWMDB57jsoi3knbPhHWm9iR3bCScAAEXQUdioDXA2WA7FEtrKJk)
- PASS — prohibited order refused by the mandate (SIZE)
- PASS — risk-breach order refused after the trade (MAINTENANCE_CAP)
- PASS — prohibited order rollback proof
- PASS — risk-breach rollback proof
- PASS — Phoenix CPI executed before the maintenance-cap refusal (invoke=8 fill=11 maintenance=25)
- PASS — transaction reverted with 6027 (0x178b) after the refusal (maintenance=25 revert=28)
- PASS — independent read: default mandate used exactly one order (ordersUsed=1)
- PASS — independent read: compliant position matches the fill (position=5 fill=5)
- PASS — independent read: breach mandate used no orders (ordersUsed=0)

Token usage: 96938 total (95261 prompt, 1677 completion).

Raw transcript: `transcript.jsonl` (LLM requests/responses, every tool call and result, owner API reads).
