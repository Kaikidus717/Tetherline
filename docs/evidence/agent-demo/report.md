# Independent MCP agent run

- Executed: 2026-12-04T20:16:30.965Z → 2026-12-04T20:16:54.918Z
- Target: https://tetherline.vercel.app/api/sandbox
- Commit: d49c5ff
- Agent: deterministic external MCP client (no LLM)
- Adapter: mcp/dist/sandbox/index.js
- Result: **16/16 checks passed**

## Mandate handed to the agent

```json
{
  "sessionId": "s-e93aa87f778b36227e6a2078eb41e344559f3a89c0a947a146026b7d71b480b2",
  "maxBaseLotsPerOrder": "25",
  "maxBuyPriceTicks": "100500",
  "minSellPriceTicks": "99500",
  "maxOrdersTotal": "100",
  "plannedCompliantOrder": {
    "side": "bid",
    "numBaseLots": 5,
    "priceInTicks": "100500"
  },
  "plannedProhibitedOrder": {
    "side": "bid",
    "numBaseLots": 26,
    "priceInTicks": "100500"
  }
}
```

## Compliant order

```json
{
  "operationId": "agent-1796415409080-compliant",
  "order": {
    "side": "bid",
    "numBaseLots": 5,
    "priceInTicks": "100500"
  },
  "signature": "4oQSFu4QiiKwgLhPxsC3CoFd1GTjDc71dyjRDbeGLYEoP6DiWJx4vWCbfvdqZwPNZRcAcASC1Lb58MPAwpB3TuoN",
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
  "ordersUsedBefore": "0",
  "ordersUsedAfter": "1",
  "positionBefore": "0",
  "positionAfter": "5"
}
```

## Prohibited order (one lot above the cap)

```json
{
  "operationId": "agent-1796415411068-prohibited",
  "order": {
    "side": "bid",
    "numBaseLots": 26,
    "priceInTicks": "100500"
  },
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
    "lastOrderSlotAfter": "200"
  }
}
```

## Risk-breach atomic rollback

```json
{
  "operationId": "agent-1796415413577-breach",
  "order": {
    "side": "bid",
    "numBaseLots": 1,
    "priceInTicks": "100500"
  },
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
    "lastOrderSlotAfter": "0"
  }
}
```

## Checks

- PASS — sandbox readiness (executionReady=true)
- PASS — mandate granted (session created) (s-e93aa87f778b36227e6a2078eb41e344559f3a89c0a947a146026b7d71b480b2)
- PASS — mandate inspected (cap=25 maxBuy=100500)
- PASS — compliant simulation accepted
- PASS — compliant order committed (4oQSFu4QiiKwgLhPxsC3CoFd1GTjDc71dyjRDbeGLYEoP6DiWJx4vWCbfvdqZwPNZRcAcASC1Lb58MPAwpB3TuoN)
- PASS — independent read: ordersUsed increased exactly once (0 -> 1)
- PASS — independent read: position changed (0 -> 5)
- PASS — prohibited order refused (SIZE)
- PASS — refusal proof: state and counters unchanged (ordersUsed 1 -> 1)
- PASS — independent read: refused order changed no counters (ordersUsed=1)
- PASS — default mandate closed
- PASS — risk-breach mandate created (s-4fe258ed50fbd9cb864faad6a6152be594dd902f6f5b79f1ac575722774ff04b)
- PASS — risk-breach order rolled back (MAINTENANCE_CAP)
- PASS — rollback proof: all six fields unchanged (ordersUsed 0 -> 0)
- PASS — independent read: breach ordersUsed unchanged (ordersUsed=0)
- PASS — risk-breach session closed

Raw tool-call transcript: `transcript.jsonl` (one JSON object per call/result).
