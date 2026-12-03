import {
  buildHawkeyeViewMarginForAssetIx,
  buildHawkeyeViewMarginIx,
  decodeHawkeyeReturnData,
  HAWKEYE_SIMULATION_COMPUTE_UNIT_LIMIT,
  type HawkeyeAssetReturn,
  type HawkeyeMarginReturn,
  type HawkeyeTraderViewAccounts,
} from "@ellipsis-labs/rise";
import {
  ComputeBudgetProgram,
  Connection,
  PublicKey,
  Transaction,
  TransactionInstruction,
  VersionedTransaction,
  type Commitment,
} from "@solana/web3.js";

import { HAWKEYE_PROGRAM_ID, type TetherlineAddresses } from "./constants.js";

/** Structural shape of a Rise instruction (programAddress/accounts/data). */
interface RiseInstruction {
  programAddress: string;
  accounts: ReadonlyArray<{ address: string; role: number }>;
  data: Uint8Array;
}

// Solana Kit AccountRole: READONLY=0, WRITABLE=1, READONLY_SIGNER=2, WRITABLE_SIGNER=3.
const ROLE_WRITABLE = 1;
const ROLE_READONLY_SIGNER = 2;
const ROLE_WRITABLE_SIGNER = 3;

function roleIsSigner(role: number): boolean {
  return role === ROLE_READONLY_SIGNER || role === ROLE_WRITABLE_SIGNER;
}

function roleIsWritable(role: number): boolean {
  return role === ROLE_WRITABLE || role === ROLE_WRITABLE_SIGNER;
}

function toWeb3Instruction(instruction: RiseInstruction): TransactionInstruction {
  return new TransactionInstruction({
    programId: new PublicKey(instruction.programAddress),
    keys: instruction.accounts.map((account) => ({
      pubkey: new PublicKey(account.address),
      isSigner: roleIsSigner(account.role),
      isWritable: roleIsWritable(account.role),
    })),
    data: Buffer.from(instruction.data as Uint8Array),
  });
}

function hawkeyeAccounts(
  addresses: TetherlineAddresses,
  traderAccount: PublicKey,
): HawkeyeTraderViewAccounts {
  return {
    phoenixProgramAddress: addresses.phoenixProgramId.toBase58(),
    globalConfigurationAddress: addresses.phoenixGlobalConfiguration.toBase58(),
    globalTraderIndex: addresses.globalTraderIndex.map((key) => key.toBase58()),
    activeTraderBuffer: addresses.activeTraderBuffer.map((key) => key.toBase58()),
    perpAssetMap: addresses.perpAssetMap.toBase58(),
    traderAccount: traderAccount.toBase58(),
  } as unknown as HawkeyeTraderViewAccounts;
}

function decodeBase64(value: string): Uint8Array {
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(value, "base64"));
  }
  const binary = atob(value);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

export class HawkeyeReadError extends Error {
  constructor(
    message: string,
    readonly logs: string[] = [],
    readonly cause?: unknown,
  ) {
    super(message);
    this.name = "HawkeyeReadError";
  }
}

interface HawkeyeReadBase {
  connection: Connection;
  feePayer: PublicKey;
  addresses: TetherlineAddresses;
  traderAccount: PublicKey;
  commitment: Commitment;
}

async function simulateView(
  base: HawkeyeReadBase,
  instruction: RiseInstruction,
): Promise<{ data: Uint8Array; logs: string[]; unitsConsumed?: number }> {
  const tx = new Transaction().add(
    ComputeBudgetProgram.setComputeUnitLimit({
      units: HAWKEYE_SIMULATION_COMPUTE_UNIT_LIMIT,
    }),
    toWeb3Instruction(instruction),
  );
  tx.feePayer = base.feePayer;
  tx.recentBlockhash = (
    await base.connection.getLatestBlockhash(base.commitment)
  ).blockhash;

  const simulation = await base.connection.simulateTransaction(
    new VersionedTransaction(tx.compileMessage()),
    {
      sigVerify: false,
      replaceRecentBlockhash: true,
      commitment: base.commitment,
    },
  );
  const logs = simulation.value.logs ?? [];
  if (simulation.value.err) {
    throw new HawkeyeReadError("Hawkeye simulation failed", logs, simulation.value.err);
  }
  const returnData = simulation.value.returnData;
  if (!returnData) {
    throw new HawkeyeReadError("Hawkeye returned no return data", logs);
  }
  if (returnData.programId !== HAWKEYE_PROGRAM_ID.toBase58()) {
    throw new HawkeyeReadError(
      `unexpected Hawkeye return program ${returnData.programId}`,
      logs,
    );
  }
  const encoded = returnData.data[0];
  if (!encoded) {
    throw new HawkeyeReadError("empty Hawkeye return data", logs);
  }
  return {
    data: decodeBase64(encoded),
    logs,
    unitsConsumed: simulation.value.unitsConsumed,
  };
}

export async function readHawkeyeMargin(
  base: HawkeyeReadBase,
): Promise<{ margin: HawkeyeMarginReturn; logs: string[]; unitsConsumed?: number }> {
  const instruction = buildHawkeyeViewMarginIx(
    hawkeyeAccounts(base.addresses, base.traderAccount),
  ) as unknown as RiseInstruction;
  const { data, logs, unitsConsumed } = await simulateView(base, instruction);
  const decoded = decodeHawkeyeReturnData(data);
  if (decoded.kind !== "view_margin") {
    throw new HawkeyeReadError(`unexpected Hawkeye return kind ${decoded.kind}`, logs);
  }
  return { margin: decoded, logs, unitsConsumed };
}

export async function readHawkeyeAsset(
  base: HawkeyeReadBase,
  assetId: number,
): Promise<{ position: HawkeyeAssetReturn; logs: string[]; unitsConsumed?: number }> {
  const instruction = buildHawkeyeViewMarginForAssetIx({
    ...hawkeyeAccounts(base.addresses, base.traderAccount),
    assetId,
  }) as unknown as RiseInstruction;
  const { data, logs, unitsConsumed } = await simulateView(base, instruction);
  const decoded = decodeHawkeyeReturnData(data);
  if (decoded.kind !== "view_margin_for_asset") {
    throw new HawkeyeReadError(`unexpected Hawkeye return kind ${decoded.kind}`, logs);
  }
  return { position: decoded, logs, unitsConsumed };
}
