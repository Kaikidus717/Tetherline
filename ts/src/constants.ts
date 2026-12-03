import { PublicKey } from "@solana/web3.js";

/** TETHERLINE program id (same as `declare_id!` in the Rust program). */
export const PROGRAM_ID = new PublicKey("D9CdXr5gH67ZQtWUnQcvGnk5rY9adyNRRsjpSECFUbDf");

/** Phoenix Eternal program id (production). */
export const PHOENIX_PROGRAM_ID = new PublicKey(
  "EtrnLzgbS7nMMy5fbD42kXiUzGg8XQzJ972Xtk1cjWih",
);
/** Phoenix log authority (production). */
export const PHOENIX_LOG_AUTHORITY = new PublicKey(
  "GdxfTLSsdSY37G6fZoYtdGDSfgFnbT2EmRpuePZxWShS",
);
/** Phoenix global configuration (production). */
export const PHOENIX_GLOBAL_CONFIGURATION = new PublicKey(
  "2zskx2iyCvb6Stg7RBZkt1f6MrF4dpYtMG3yMvKwqtUZ",
);
/** Phoenix Hawkeye margin reader program. */
export const HAWKEYE_PROGRAM_ID = new PublicKey(
  "RiSeVw3ZjNfsaXPRb4mgaqYaEEt41pNNJoDvVh7pgQj",
);
/** Canonical Phoenix perp asset map (mainnet). */
export const PERP_ASSET_MAP = new PublicKey(
  "2yLiFHyZiTj6339LJfn8PJfZPNpxdtDsq6iXi8A7Xt67",
);
/** Index-0 global trader index header (mainnet). */
export const GLOBAL_TRADER_INDEX = [
  new PublicKey("HCrPXLByGqRh2szQi3gj7oRdRVBNi1gccAyn4CQCT3HK"),
] as const;
/** Index-0 active trader buffer header (mainnet). */
export const ACTIVE_TRADER_BUFFER = [
  new PublicKey("2U32rSzzrQS3eVmGHsnbw5kcqKF3wQXpHGd3hMq5YJok"),
] as const;

export const SYSTEM_PROGRAM_ID = new PublicKey("11111111111111111111111111111111");

export const MANDATE_SEED = Buffer.from("mandate");
export const GUARD_SEED = Buffer.from("guard");

/** Borsh size of the Mandate account (must match the Rust `MANDATE_SPACE`). */
export const MANDATE_SPACE = 250;
export const MANDATE_VERSION = 1;
/** sha2_const("account:tetherline_mandate"), little-endian. */
export const MANDATE_DISC = 0x6e8a02f21ae8900fn;
export const MAX_U64 = (1n << 64n) - 1n;

/** Instruction discriminators, first 8 bytes of sha256("global:<name>"). */
export const TAGS = {
  openMandate: Buffer.from("7491be1c56df694a", "hex"),
  updateMandate: Buffer.from("4583f81d69328b1e", "hex"),
  guardedOrder: Buffer.from("ae832c4bb3355d63", "hex"),
  closeMandate: Buffer.from("7557bd05fe7df8b4", "hex"),
} as const;

/** Phoenix `DelegateTrader` discriminator (copied from rise-public instructions.json). */
export const DELEGATE_TRADER_DISC = Buffer.from("03a4c06a775b7ae0", "hex");

export interface TetherlineAddresses {
  programId: PublicKey;
  phoenixProgramId: PublicKey;
  phoenixLogAuthority: PublicKey;
  phoenixGlobalConfiguration: PublicKey;
  hawkeyeProgramId: PublicKey;
  perpAssetMap: PublicKey;
  globalTraderIndex: PublicKey[];
  activeTraderBuffer: PublicKey[];
}

export const DEFAULT_ADDRESSES: TetherlineAddresses = {
  programId: PROGRAM_ID,
  phoenixProgramId: PHOENIX_PROGRAM_ID,
  phoenixLogAuthority: PHOENIX_LOG_AUTHORITY,
  phoenixGlobalConfiguration: PHOENIX_GLOBAL_CONFIGURATION,
  hawkeyeProgramId: HAWKEYE_PROGRAM_ID,
  perpAssetMap: PERP_ASSET_MAP,
  globalTraderIndex: [...GLOBAL_TRADER_INDEX],
  activeTraderBuffer: [...ACTIVE_TRADER_BUFFER],
};

export function mergeAddresses(
  overrides?: Partial<TetherlineAddresses>,
): TetherlineAddresses {
  return {
    ...DEFAULT_ADDRESSES,
    ...overrides,
    globalTraderIndex: overrides?.globalTraderIndex ?? [...DEFAULT_ADDRESSES.globalTraderIndex],
    activeTraderBuffer:
      overrides?.activeTraderBuffer ?? [...DEFAULT_ADDRESSES.activeTraderBuffer],
  };
}
