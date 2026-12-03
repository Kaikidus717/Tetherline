import { PublicKey } from "@solana/web3.js";

import {
  DEFAULT_ADDRESSES,
  GUARD_SEED,
  MANDATE_SEED,
} from "./constants.js";

/** `["mandate", trader_account]` under the TETHERLINE program. */
export function mandatePda(
  traderAccount: PublicKey,
  programId: PublicKey = DEFAULT_ADDRESSES.programId,
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [MANDATE_SEED, traderAccount.toBuffer()],
    programId,
  );
}

/** `["guard", trader_account]` under the TETHERLINE program. */
export function guardPda(
  traderAccount: PublicKey,
  programId: PublicKey = DEFAULT_ADDRESSES.programId,
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [GUARD_SEED, traderAccount.toBuffer()],
    programId,
  );
}

/**
 * Phoenix trader PDA:
 * `["trader", authority, [portfolio_index, subaccount_index]]`.
 *
 * The two index bytes are ONE seed, matching the Rust program and the deployed
 * fixture (`GHkq1eHeZGi96RmGPZ23e3BDEcdfpPzsPwpYdm17SWgc` for taker0).
 */
export function phoenixTraderPda(
  authority: PublicKey,
  portfolioIndex: number,
  subaccountIndex: number,
  phoenixProgramId: PublicKey = DEFAULT_ADDRESSES.phoenixProgramId,
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from("trader"),
      authority.toBuffer(),
      Buffer.from([portfolioIndex, subaccountIndex]),
    ],
    phoenixProgramId,
  );
}

/** `["spline", orderbook]` under the Phoenix program. */
export function splineCollectionPda(
  orderbook: PublicKey,
  phoenixProgramId: PublicKey = DEFAULT_ADDRESSES.phoenixProgramId,
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("spline"), orderbook.toBuffer()],
    phoenixProgramId,
  );
}

/** Index-0 global trader index header PDA. */
export function globalTraderIndexHeaderPda(
  phoenixProgramId: PublicKey = DEFAULT_ADDRESSES.phoenixProgramId,
): PublicKey {
  const index = Buffer.alloc(2);
  index.writeUInt16LE(0, 0);
  return PublicKey.findProgramAddressSync(
    [Buffer.from("global_trader_index"), index],
    phoenixProgramId,
  )[0];
}

/** Index-0 active trader buffer header PDA. */
export function activeTraderBufferHeaderPda(
  phoenixProgramId: PublicKey = DEFAULT_ADDRESSES.phoenixProgramId,
): PublicKey {
  const index = Buffer.alloc(2);
  index.writeUInt16LE(0, 0);
  return PublicKey.findProgramAddressSync(
    [Buffer.from("active_trader_buffer"), index],
    phoenixProgramId,
  )[0];
}
