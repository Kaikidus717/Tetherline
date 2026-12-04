# Post-CPI rollback proof

`risk-breach-response.json` is a real production response from a `risk_breach` mandate. It shows
that the maintenance-cap violation is detected **after** the Phoenix order CPI, not before it.

| Log index | Line | Meaning |
|---|---|---|
| 3 | `RiSeVw3… invoke [2]` | Hawkeye PRE margin read |
| 8 | `Phoenix Eternal: Place Market Order` | Phoenix CPI begins |
| 11 | `Successfully added position to selected trader` | the venue fill actually happened |
| 20 | `EtrnLzgb… success` | Phoenix CPI returned a fill payload |
| 21 | `RiSeVw3… invoke [2]` | Hawkeye POST margin read |
| 25 | `TETHERLINE_MAINTENANCE_CAP actual=335000 limit=1` | post-trade rule fails |
| 28 | `D9CdXr… failed: custom program error: 0x178b` | 6027 = MAINTENANCE_CAP, whole tx reverts |

The `state` block in the same response proves the revert committed nothing:

```text
traderBytesUnchanged=true mandateBytesUnchanged=true positionUnchanged=true
marginUnchanged=true mandateCountersUnchanged=true ordersUsed 0 -> 0
lastOrderSlot 0 -> 0
```

The same ordering is asserted as a regression test in
`sandbox/tests/api.rs::risk_breach_order_rolls_back_atomically`: the Phoenix invocation and fill
success log must precede `TETHERLINE_MAINTENANCE_CAP`, and the transaction must fail with
`0x178b`. The real LLM agent run (`../agent-llm/report.md`) independently observed the same order
(`invoke=8 fill=11 maintenance=25 revert=28`).

Reproduce:

```bash
# start the sandbox, then:
SID=$(curl -s -X POST http://127.0.0.1:8787/session -H 'content-type: application/json' \
  -d '{"preset":"risk_breach"}' | jq -r .session.sessionId)
curl -s -X POST http://127.0.0.1:8787/place -H "x-session-id: $SID" \
  -H 'content-type: application/json' -H "idempotency-key: cpi-proof-$(date +%s)" \
  -d '{"side":"bid","numBaseLots":1,"priceInTicks":100500}' | jq '.refusal.rule, .state, .logs'
curl -s -X POST http://127.0.0.1:8787/close -H "x-session-id: $SID"
```
