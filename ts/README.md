# @tetherline/sdk

TypeScript SDK for **TETHERLINE** — an on-chain risk leash for AI trading agents on Phoenix
perpetuals.

The SDK builds the exact TETHERLINE instructions, derives its PDAs, reads the on-chain mandate,
reads Hawkeye margin/position, simulates `guarded_order` through the real venue, and decodes
`TETHERLINE_*` refusals into structured data (code, rule, actual, limit, suggestion).

> **Status:** built and unit-tested against Rust-generated Borsh vectors and the official Rise
> fixture addresses. The TETHERLINE program is **deployed on devnet**
> (`D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf`), but Phoenix Eternal and Hawkeye are not on
> devnet, so live venue calls still require a mainnet deployment (outside the U.S.), a local fork,
> or the LiteSVM harness. Nothing here is audited.

## Install / build

From the repository root:

```bash
corepack pnpm install
corepack pnpm --filter @tetherline/sdk build
corepack pnpm --filter @tetherline/sdk test
```

The workspace pins:
`@ellipsis-labs/rise@0.11.1`, `@solana/web3.js@1.99.0` (1.x), TypeScript 5.9.3,
Vitest 4.1.12. The SDK uses the Rise TS SDK for the Hawkeye
`ViewMargin`/`ViewMarginForAsset` instruction builders and return-data decoders, and converts
those instructions to `@solana/web3.js` `TransactionInstruction`s.

## Read the mandate

```ts
import { Connection, Keypair } from "@solana/web3.js";
import { TetherlineClient } from "@tetherline/sdk";

const agent = Keypair.fromSecretKey(/* agent key */);
const client = new TetherlineClient({
  connection: new Connection(process.env.RPC_URL!, "confirmed"),
  agentKeypair: agent,          // fee payer for simulations and real orders
  cluster: "devnet",            // optional: mainnet-beta (default) | devnet
  // addresses: { ... }         // optional overrides for non-mainnet deployments
});

const limits = await client.getLimits({ traderAccount });
console.log(limits.mandate.maxBaseLotsPerOrder, limits.mandate.maxBuyPriceTicks);
console.log(limits.expired, limits.paused, limits.remainingOrders);
```

`getLimits` returns the raw `Mandate` (bigint/PublicKey values), the derived mandate address, the
current slot, expiry/pause flags, remaining orders (`null` when the cap is disabled), and
`provenance: { source, fetchedAt, slot? }`.

## Margin and position reads

```ts
const margin = await client.readMargin({ traderAccount });
// margin.margin: HawkeyeMarginReturn (collateralQuoteLots, freeCollateralQuoteLots,
// maintenanceMarginQuoteLots, isLiquidatable, unrealizedPnlQuoteLots, ...)

const position = await client.readPosition({ traderAccount });
// position.position: HawkeyeAssetReturn (baseLots, entryPriceQuoteLotsPerBaseLot,
// markPriceTicks, unrealizedPnlQuoteLots, maintenanceMarginQuoteLots, ...)
```

Both use Hawkeye `ViewMargin`/`ViewMarginForAsset` inside `simulateTransaction` and decode the
return data with the Rise SDK. They require a funded fee payer (`agentKeypair` or `feePayer`).

## Simulate an order (no transaction sent)

```ts
const simulation = await client.simulateOrder({
  traderAccount,
  side: "bid",              // "bid" | "ask"
  numBaseLots: 5n,          // raw base lots
  priceInTicks: 100_500n,   // raw Phoenix ticks
  matchLimit: 10n,
  minBaseLotsToFill: 1n,
  // lastValidSlot: 0n,
});

if (simulation.accepted) {
  console.log(simulation.pre, simulation.post); // PRE/POST margin snapshots
} else {
  console.log(simulation.refusal);
  // {
  //   code: 6010, name: "SizeTooLarge", rule: "SIZE",
  //   actual: 26n, limit: 25n,
  //   message: "SIZE actual=26 limit=25",
  //   suggestion: "Reduce numBaseLots to the mandate's per-order cap."
  // }
  console.log(simulation.preMargin); // best-effort PRE Hawkeye snapshot
}
```

The simulation returns `logs`, `unitsConsumed`, `pre`/`post` from the program's `TETHERLINE_OK`
log when accepted, and `refusal` + `preMargin` when refused. It never signs or sends.

## Place a real order

```ts
const placement = await client.placeOrder({
  traderAccount,
  side: "ask",
  numBaseLots: 2n,
  priceInTicks: 99_500n,
  // simulateFirst: true (default) - refuses to send a rejected order
  // skipPreflight: false
  // sendRefusedDemo: false - demo only; sends a known-refused order on-chain
});

console.log(placement.accepted, placement.signature, placement.explorerUrl);
```

`placeOrder` simulates first by default. If the simulation is refused it returns
`{ accepted: false, sent: false, refusal, ... }` and does not send. Set `sendRefusedDemo: true`
(usually with `skipPreflight: true`) to land a refused demo transaction. On-chain failures are
fetched back and decoded to the same structured refusal. The agent key signs the transaction;
the guard PDA signs the Phoenix CPI inside the program.

## Sampled max-safe-size

```ts
const ladder = await client.findLargestSafeSize(
  { traderAccount, side: "bid", priceInTicks: 100_500n },
  [1n, 2n, 5n, 10n, 25n, 50n],
);
console.log(ladder.largestSizeTested); // label UI as "largest size tested"
```

Every sample is simulated; the helper never assumes monotonicity or binary-searches.

## Owner flows (instruction builders)

```ts
import {
  buildDelegateToGuardInstruction,
  buildOpenMandateInstruction,
  buildUpdateMandateInstruction,
  buildCloseMandateInstruction,
  buildGuardedOrderInstruction,
} from "@tetherline/sdk";

// 1) Owner delegates Phoenix position_authority to the guard PDA.
const delegate = buildDelegateToGuardInstruction({ owner, traderAccount });

// 2) Owner opens the mandate (owner/trader/orderbook + OpenMandateArgs).
const open = buildOpenMandateInstruction({ owner, traderAccount, orderbook, args });

// 3) Agent orders (the client above); owner updates/pauses/rotates and closes atomically.
```

The builders expose the exact account order, signer/writable flags, Borsh arguments, and
instruction discriminators used by the on-chain program. Account order is covered by tests.

## Structured refusals and errors

- `decodeErrorCode(error)` extracts a Solana custom error code from simulation/send errors.
- `parseTetherlineLogs(logs)` parses `TETHERLINE_OK` and `TETHERLINE_<RULE> actual= limit=` lines.
- `refusalFrom(error, logs)` builds `{ code, name, rule, actual, limit, message, suggestion }`.
- `TETHERLINE_ERROR_NAMES` maps 6000-6044 to names.
- `TetherlineSdkError`, `MandateNotFoundError`, and `HawkeyeReadError` cover RPC/config failures.

## Units, addresses, and limits

- All sizes are **base lots** and prices are **ticks**; quote/collateral values are quote lots.
  u64 values are `bigint`. MCP/JSON transports convert them to decimal strings.
- Default addresses are the mainnet Phoenix/Hawkeye/TETHERLINE accounts. Override
  `addresses` for devnet, a fork, or a different program deployment.
- The program is **deployed on devnet** at `D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf`.
  Devnet does not host Phoenix Eternal or Hawkeye, so no mandate can be opened there and
  `getLimits`/`readMargin` cannot return a live snapshot. simulate/place require a working
  venue: mainnet (outside the U.S.) or a fork. Default addresses remain mainnet.
- The SDK does not store or log private keys. The caller supplies a `Keypair` (or a KMS-backed
  signer integration later) and is responsible for funding the agent with a little SOL.
- Unaudited. Limits apply at execution time; later price moves, fees, funding, and a stale
  corridor can still lose money. Never claim "cannot lose funds" or "cannot get liquidated".

## Tests

`corepack pnpm --filter @tetherline/sdk test` runs 22 unit tests:

- exact Rust Borsh vectors for open/update/guarded/close plus account order;
- mandate 250-byte decode/encode round-trip;
- PDA derivation against the real fixture `taker0 -> GHkq...` and canonical GTI/ATB headers;
- `TETHERLINE_OK` / breach log parsing and structured refusals;
- sampled max-safe-size non-monotonic behavior;
- JSON-safe bigint/PublicKey conversion.

