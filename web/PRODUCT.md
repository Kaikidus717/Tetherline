# TETHERLINE web product

- **User:** a judge/operator evaluating whether autonomous agent execution is bounded by enforceable risk authority.
- **Job:** start a local session, simulate, commit a compliant order, trigger a post-trade breach, inspect actual rollback evidence, and audit the environment.
- **Environment:** local LiteSVM with real Phoenix Eternal/Ember/Hawkeye and TETHERLINE SBFs. Never live trading.
- **Authority:** owner-defined mandate; agent signs orders; guard PDA signs Phoenix; LiteSVM returns before/after state.
- **Non-negotiable truth:** no fake balances, positions, fills, history, order-book depth, equity or market feed. Missing data is shown as unavailable. Preview and committed states never blur.
- **Security:** session IDs stay in memory, out of URLs/logs; sandbox bound locally; public use requires an authenticated, rate-limited proxy.
