import type { HawkeyeAssetReturn, HawkeyeMarginReturn } from "@ellipsis-labs/rise";
import {
  ComputeBudgetProgram,
  Connection,
  Keypair,
  PublicKey,
  Transaction,
  VersionedTransaction,
  type Commitment,
  type Finality,
  type TransactionInstruction,
  type TransactionSignature,
} from "@solana/web3.js";

import { mergeAddresses, type TetherlineAddresses } from "./constants.js";
import {
  extractErrorLogs,
  parseTetherlineLogs,
  refusalFrom,
  type TetherlineOkLog,
  type TetherlineRefusal,
} from "./decode.js";
import { readHawkeyeAsset, readHawkeyeMargin } from "./hawkeye.js";
import {
  buildGuardedOrderInstruction,
  type GuardedOrderArgs,
  type Side,
} from "./instructions.js";
import {
  decodeMandate,
  mandateIsExpired,
  mandateRemainingOrders,
  type Mandate,
} from "./mandate.js";
import { mandatePda } from "./pda.js";

export interface TetherlineClientConfig {
  connection: Connection;
  addresses?: Partial<TetherlineAddresses>;
  feePayer?: PublicKey;
  agentKeypair?: Keypair;
  commitment?: Commitment;
  cluster?: "mainnet-beta" | "devnet";
}

export interface Provenance {
  source: string;
  fetchedAt: string;
  slot?: number;
}

export interface MandateRef {
  traderAccount?: PublicKey;
  mandate?: PublicKey;
}

export interface ResolvedMandate {
  mandateAddress: PublicKey;
  mandate: Mandate;
}

export interface LimitsResult {
  mandateAddress: PublicKey;
  traderAccount: PublicKey;
  mandate: Mandate;
  currentSlot: number;
  expired: boolean;
  paused: boolean;
  remainingOrders: bigint | null;
  provenance: Provenance;
}

export interface MarginResult {
  margin: HawkeyeMarginReturn;
  logs: string[];
  unitsConsumed?: number;
  provenance: Provenance;
}

export interface PositionResult {
  position: HawkeyeAssetReturn;
  logs: string[];
  unitsConsumed?: number;
  provenance: Provenance;
}

export interface OrderRequest extends MandateRef {
  /** Signer/fee payer for simulation; defaults to the configured fee payer. */
  agent?: PublicKey;
  side: Side;
  numBaseLots: bigint;
  priceInTicks: bigint;
  lastValidSlot?: bigint;
  matchLimit?: bigint;
  minBaseLotsToFill?: bigint;
  /** Read PRE margin separately when the simulation is refused (default true). */
  includePreMargin?: boolean;
}

export interface MarginSnapshot {
  collateral: bigint;
  freeCollateral: bigint;
  maintenance: bigint;
  liquidatable?: boolean;
}

export interface SimulationResult {
  ok: boolean;
  accepted: boolean;
  refusal?: TetherlineRefusal;
  logs: string[];
  unitsConsumed?: number;
  pre?: MarginSnapshot;
  post?: MarginSnapshot;
  preMargin?: HawkeyeMarginReturn;
  signature?: TransactionSignature;
  explorerUrl?: string;
  sent?: boolean;
  provenance: Provenance;
}

export interface PlaceOrderRequest extends OrderRequest {
  agentKeypair?: Keypair;
  skipPreflight?: boolean;
  /** Simulate first and refuse to send a rejected order (default true). */
  simulateFirst?: boolean;
  /** Demo-only: send a known-refused order with preflight skipped. */
  sendRefusedDemo?: boolean;
}

export interface LargestSafeSizeResult {
  largestSizeTested: bigint | null;
  sizes: bigint[];
  results: SimulationResult[];
}

export class TetherlineSdkError extends Error {
  constructor(
    message: string,
    readonly code?: number,
    readonly logs: string[] = [],
    readonly signature?: string,
  ) {
    super(message);
    this.name = "TetherlineSdkError";
  }
}

export class MandateNotFoundError extends TetherlineSdkError {
  constructor(mandateAddress: PublicKey) {
    super(`TETHERLINE mandate not found: ${mandateAddress.toBase58()}`);
    this.name = "MandateNotFoundError";
  }
}

function provenance(source: string, slot?: number): Provenance {
  return {
    source,
    fetchedAt: new Date().toISOString(),
    ...(slot !== undefined ? { slot } : {}),
  };
}

const DEFAULT_SIM_SIZES = [1n, 2n, 5n, 10n, 25n, 50n, 100n, 250n, 500n, 1_000n];

export class TetherlineClient {
  readonly connection: Connection;
  readonly addresses: TetherlineAddresses;
  readonly feePayer?: PublicKey;
  readonly agentKeypair?: Keypair;
  readonly commitment: Commitment;
  readonly cluster: "mainnet-beta" | "devnet";

  constructor(config: TetherlineClientConfig) {
    this.connection = config.connection;
    this.addresses = mergeAddresses(config.addresses);
    this.agentKeypair = config.agentKeypair;
    this.feePayer = config.feePayer ?? config.agentKeypair?.publicKey;
    this.commitment = config.commitment ?? "confirmed";
    this.cluster = config.cluster ?? "mainnet-beta";
  }

  static fromRpc(
    rpcUrl: string,
    options: Omit<TetherlineClientConfig, "connection"> = {},
  ): TetherlineClient {
    return new TetherlineClient({
      ...options,
      connection: new Connection(rpcUrl, options.commitment ?? "confirmed"),
    });
  }

  private requireFeePayer(): PublicKey {
    if (!this.feePayer) {
      throw new TetherlineSdkError(
        "a feePayer or agentKeypair is required for Hawkeye margin reads",
      );
    }
    return this.feePayer;
  }

  async resolveMandate(ref: MandateRef): Promise<ResolvedMandate> {
    if (!ref.mandate && !ref.traderAccount) {
      throw new TetherlineSdkError("traderAccount or mandate is required");
    }
    const mandateAddress =
      ref.mandate ?? mandatePda(ref.traderAccount!, this.addresses.programId)[0];
    const info = await this.connection.getAccountInfo(mandateAddress, this.commitment);
    if (!info) throw new MandateNotFoundError(mandateAddress);
    if (!info.owner.equals(this.addresses.programId)) {
      throw new TetherlineSdkError(
        `account ${mandateAddress.toBase58()} is owned by ${info.owner.toBase58()}, not TETHERLINE`,
      );
    }
    const mandate = decodeMandate(new Uint8Array(info.data));
    if (ref.traderAccount && !mandate.traderAccount.equals(ref.traderAccount)) {
      throw new TetherlineSdkError(
        `mandate trader ${mandate.traderAccount.toBase58()} does not match ${ref.traderAccount.toBase58()}`,
      );
    }
    return { mandateAddress, mandate };
  }

  async getLimits(ref: MandateRef): Promise<LimitsResult> {
    const { mandateAddress, mandate } = await this.resolveMandate(ref);
    const currentSlot = await this.connection.getSlot(this.commitment);
    return {
      mandateAddress,
      traderAccount: mandate.traderAccount,
      mandate,
      currentSlot,
      expired: mandateIsExpired(mandate, currentSlot),
      paused: mandate.paused !== 0,
      remainingOrders: mandateRemainingOrders(mandate),
      provenance: provenance("rpc:getAccountInfo", currentSlot),
    };
  }

  async readMargin(ref: MandateRef): Promise<MarginResult> {
    const { mandate } = await this.resolveMandate(ref);
    const result = await readHawkeyeMargin({
      connection: this.connection,
      feePayer: this.requireFeePayer(),
      addresses: this.addresses,
      traderAccount: mandate.traderAccount,
      commitment: this.commitment,
    });
    return {
      margin: result.margin,
      logs: result.logs,
      unitsConsumed: result.unitsConsumed,
      provenance: provenance("rpc:simulateTransaction:hawkeye.view_margin"),
    };
  }

  async readPosition(ref: MandateRef, assetId?: number): Promise<PositionResult> {
    const { mandate } = await this.resolveMandate(ref);
    const result = await readHawkeyeAsset(
      {
        connection: this.connection,
        feePayer: this.requireFeePayer(),
        addresses: this.addresses,
        traderAccount: mandate.traderAccount,
        commitment: this.commitment,
      },
      assetId ?? mandate.assetId,
    );
    return {
      position: result.position,
      logs: result.logs,
      unitsConsumed: result.unitsConsumed,
      provenance: provenance("rpc:simulateTransaction:hawkeye.view_margin_for_asset"),
    };
  }

  private async simulateInstruction(
    feePayer: PublicKey,
    instruction: TransactionInstruction,
  ) {
    const transaction = new Transaction().add(
      ComputeBudgetProgram.setComputeUnitLimit({ units: 200_000 }),
      instruction,
    );
    transaction.feePayer = feePayer;
    transaction.recentBlockhash = (
      await this.connection.getLatestBlockhash(this.commitment)
    ).blockhash;
    return this.connection.simulateTransaction(
      new VersionedTransaction(transaction.compileMessage()),
      {
        sigVerify: false,
        replaceRecentBlockhash: true,
        commitment: this.commitment,
      },
    );
  }

  private snapshot(ok: TetherlineOkLog, side: "pre" | "post"): MarginSnapshot {
    return side === "pre"
      ? {
          collateral: ok.preCollateral,
          freeCollateral: ok.preFree,
          maintenance: ok.preMaint,
        }
      : {
          collateral: ok.postCollateral,
          freeCollateral: ok.postFree,
          maintenance: ok.postMaint,
          liquidatable: ok.liquidatable !== 0,
        };
  }

  async simulateOrder(req: OrderRequest): Promise<SimulationResult> {
    const { mandateAddress, mandate } = await this.resolveMandate(req);
    const agent = req.agent ?? this.feePayer;
    if (!agent) {
      throw new TetherlineSdkError("agent or feePayer is required to simulate an order");
    }
    const args: GuardedOrderArgs = {
      side: req.side,
      numBaseLots: req.numBaseLots,
      priceInTicks: req.priceInTicks,
      lastValidSlot: req.lastValidSlot,
      matchLimit: req.matchLimit,
      minBaseLotsToFill: req.minBaseLotsToFill,
    };
    const instruction = buildGuardedOrderInstruction({
      agent,
      traderAccount: mandate.traderAccount,
      orderbook: mandate.orderbook,
      mandate: mandateAddress,
      args,
      addresses: this.addresses,
    });
    const simulation = await this.simulateInstruction(agent, instruction);
    const logs = simulation.value.logs ?? [];
    const parsed = parseTetherlineLogs(logs);
    const accepted = simulation.value.err === null && parsed.ok !== undefined;
    const refusal = accepted ? undefined : refusalFrom(simulation.value.err, logs);

    let preMargin: HawkeyeMarginReturn | undefined;
    if (!accepted && (req.includePreMargin ?? true)) {
      try {
        preMargin = (await this.readMargin({ mandate: mandateAddress })).margin;
      } catch {
        // Best-effort PRE context; the refusal itself is still returned.
      }
    }

    return {
      ok: accepted,
      accepted,
      refusal,
      logs,
      unitsConsumed: simulation.value.unitsConsumed,
      pre: parsed.ok ? this.snapshot(parsed.ok, "pre") : undefined,
      post: parsed.ok ? this.snapshot(parsed.ok, "post") : undefined,
      preMargin,
      provenance: provenance("rpc:simulateTransaction:tetherline.guarded_order"),
    };
  }

  async placeOrder(req: PlaceOrderRequest): Promise<SimulationResult> {
    const keypair = req.agentKeypair ?? this.agentKeypair;
    if (!keypair) {
      throw new TetherlineSdkError("agentKeypair is required to place an order");
    }
    const { mandateAddress, mandate } = await this.resolveMandate(req);
    const simulateFirst = req.simulateFirst ?? true;
    let simulation: SimulationResult | undefined;
    if (simulateFirst) {
      simulation = await this.simulateOrder({
        ...req,
        agent: keypair.publicKey,
        includePreMargin: true,
      });
      if (!simulation.accepted && !req.sendRefusedDemo) {
        return { ...simulation, sent: false };
      }
    }

    const args: GuardedOrderArgs = {
      side: req.side,
      numBaseLots: req.numBaseLots,
      priceInTicks: req.priceInTicks,
      lastValidSlot: req.lastValidSlot,
      matchLimit: req.matchLimit,
      minBaseLotsToFill: req.minBaseLotsToFill,
    };
    const instruction = buildGuardedOrderInstruction({
      agent: keypair.publicKey,
      traderAccount: mandate.traderAccount,
      orderbook: mandate.orderbook,
      mandate: mandateAddress,
      args,
      addresses: this.addresses,
    });
    const latest = await this.connection.getLatestBlockhash(this.commitment);
    const transaction = new Transaction().add(
      ComputeBudgetProgram.setComputeUnitLimit({ units: 200_000 }),
      instruction,
    );
    transaction.feePayer = keypair.publicKey;
    transaction.recentBlockhash = latest.blockhash;
    transaction.sign(keypair);

    let signature: TransactionSignature;
    try {
      signature = await this.connection.sendRawTransaction(transaction.serialize(), {
        skipPreflight: req.skipPreflight ?? false,
        preflightCommitment: this.commitment,
        maxRetries: 3,
      });
    } catch (error) {
      const logs = extractErrorLogs(error);
      return {
        ...(simulation ?? {
          ok: false,
          accepted: false,
          logs: [],
          provenance: provenance("rpc:sendTransaction"),
        }),
        ok: false,
        accepted: false,
        sent: false,
        logs,
        refusal: refusalFrom(error, logs),
        provenance: provenance("rpc:sendTransaction"),
      };
    }

    try {
      await this.connection.confirmTransaction(
        {
          signature,
          blockhash: latest.blockhash,
          lastValidBlockHeight: latest.lastValidBlockHeight,
        },
        this.commitment,
      );
    } catch {
      // Fetch the transaction below; confirmation may have timed out.
    }

    const info = await this.fetchTransaction(signature);
    const logs = info?.meta?.logMessages ?? simulation?.logs ?? [];
    const parsed = parseTetherlineLogs(logs);
    const error = info?.meta?.err ?? null;
    const accepted = info !== null && error === null;
    const refusal = accepted
      ? undefined
      : info === null
        ? {
            name: "TetherlineConfirmationPending",
            message: "transaction is not available from RPC yet",
            suggestion: "Check the signature on Solscan before retrying.",
          }
        : refusalFrom(error, logs);

    return {
      ok: accepted,
      accepted,
      refusal,
      logs,
      unitsConsumed: simulation?.unitsConsumed,
      pre: parsed.ok ? this.snapshot(parsed.ok, "pre") : simulation?.pre,
      post: parsed.ok ? this.snapshot(parsed.ok, "post") : simulation?.post,
      preMargin: simulation?.preMargin,
      signature,
      explorerUrl: this.explorerUrl(signature),
      sent: true,
      provenance: provenance("rpc:sendTransaction"),
    };
  }

  /**
   * Sample a ladder of sizes and report the largest passing sample.
   * Label the result "largest size tested" — never binary-search here.
   */
  async findLargestSafeSize(
    req: OrderRequest,
    sizes: readonly bigint[] = DEFAULT_SIM_SIZES,
  ): Promise<LargestSafeSizeResult> {
    const sorted = [...sizes].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const results: SimulationResult[] = [];
    let largestSizeTested: bigint | null = null;
    for (const size of sorted) {
      const result = await this.simulateOrder({
        ...req,
        numBaseLots: size,
        includePreMargin: false,
      });
      results.push(result);
      if (result.accepted && (largestSizeTested === null || size > largestSizeTested)) {
        largestSizeTested = size;
      }
    }
    return { largestSizeTested, sizes: sorted, results };
  }

  private explorerUrl(signature: TransactionSignature): string {
    const base = `https://solscan.io/tx/${signature}`;
    return this.cluster === "devnet" ? `${base}?cluster=devnet` : base;
  }

  private async fetchTransaction(signature: TransactionSignature) {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const info = await this.connection.getTransaction(signature, {
        commitment: this.commitment as Finality,
        maxSupportedTransactionVersion: 0,
      });
      if (info) return info;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    return null;
  }
}
