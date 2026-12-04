import { z } from "zod";

/** Decimal string; on-chain quantities may be signed (PnL, base lots). */
export const zQuantity = z.string().regex(/^-?\d+$/, "expected a decimal integer string");
/** Non-negative decimal string. */
export const zU64 = z.string().regex(/^\d+$/, "expected an unsigned decimal string");

export const zPreset = z.enum(["default", "risk_breach"]);
export const zSide = z.enum(["bid", "ask"]);
export const zExecutionOutcome = z.enum([
  "read",
  "simulated",
  "executed",
  "rejected",
]);

export const zExecution = z.object({
  mode: z.string(),
  live: z.boolean(),
  outcome: zExecutionOutcome,
  simulated: z.boolean(),
  committed: z.boolean(),
  signature: z.string().nullable(),
  computeUnits: z.string().nullable(),
});

export const zMarket = z.object({
  symbol: z.string(),
  assetId: z.number().int(),
  orderbook: z.string(),
  quoteDecimals: z.number().int(),
  defaultBidPriceTicks: zQuantity,
  defaultAskPriceTicks: zQuantity,
});

export const zSessionInfo = z.object({
  sessionId: z.string(),
  preset: zPreset,
  execution: zExecution,
  owner: z.string(),
  agent: z.string(),
  traderAccount: z.string(),
  mandate: z.string(),
  guard: z.string(),
  orderbook: z.string(),
  market: zMarket,
  ttlSeconds: z.number().int(),
  createdAtUnix: z.number().int(),
});

export const zMandate = z.object({
  owner: z.string(),
  agent: z.string(),
  traderAccount: z.string(),
  orderbook: z.string(),
  assetId: z.number().int(),
  paused: z.boolean(),
  expiresAtSlot: zU64,
  maxBaseLotsPerOrder: zU64,
  maxBuyPriceTicks: zU64,
  minSellPriceTicks: zU64,
  minSlotsBetweenOrders: zU64,
  maxOrdersTotal: zU64,
  ordersUsed: zU64,
  lastOrderSlot: zU64,
  minFreeCollateralQuoteLots: zU64,
  minCollateralQuoteLots: zU64,
  maxMaintenanceMarginQuoteLots: zU64,
  maxCollateralDropQuoteLots: zU64,
  maxNetExposureBaseLots: zU64,
  reduceOnly: z.boolean(),
  allowFlip: z.boolean(),
  bump: z.number().int(),
  guardBump: z.number().int(),
});

export const zMargin = z.object({
  positionCount: z.number().int(),
  riskState: z.number().int(),
  riskTier: z.number().int(),
  isLiquidatable: z.boolean(),
  collateralQuoteLots: zQuantity,
  effectiveCollateralQuoteLots: zQuantity,
  freeCollateralQuoteLots: zQuantity,
  withdrawableCollateralQuoteLots: zQuantity,
  initialMarginQuoteLots: zQuantity,
  maintenanceMarginQuoteLots: zQuantity,
  cancelMarginQuoteLots: zQuantity,
  backstopMarginQuoteLots: zQuantity,
  highRiskMarginQuoteLots: zQuantity,
  unrealizedPnlQuoteLots: zQuantity,
  discountedUnrealizedPnlQuoteLots: zQuantity,
  unsettledFundingQuoteLots: zQuantity,
});

export const zPosition = z.object({
  assetId: z.number().int(),
  hasPositionOrOrders: z.boolean(),
  riskState: z.number().int(),
  riskTier: z.number().int(),
  baseLots: zQuantity,
  virtualQuoteLots: zQuantity,
  markPriceTicks: zQuantity,
  entryPriceQuoteLotsPerBaseLot: zQuantity,
  positionValueQuoteLots: zQuantity,
  unrealizedPnlQuoteLots: zQuantity,
  discountedUnrealizedPnlQuoteLots: zQuantity,
  unsettledFundingQuoteLots: zQuantity,
  initialMarginQuoteLots: zQuantity,
  maintenanceMarginQuoteLots: zQuantity,
  cancelMarginQuoteLots: zQuantity,
  backstopMarginQuoteLots: zQuantity,
  highRiskMarginQuoteLots: zQuantity,
});

export const zLimitsResponse = z.object({
  ok: z.boolean(),
  sessionId: z.string(),
  execution: zExecution,
  mandate: zMandate,
  currentSlot: zU64,
  expired: z.boolean(),
  paused: z.boolean(),
  remainingOrders: zU64.nullable(),
});

export const zMarginResponse = z.object({
  ok: z.boolean(),
  sessionId: z.string(),
  execution: zExecution,
  margin: zMargin,
});

export const zPositionResponse = z.object({
  ok: z.boolean(),
  sessionId: z.string(),
  execution: zExecution,
  position: zPosition,
});

export const zOrderEcho = z.object({
  side: zSide,
  numBaseLots: z.number().int(),
  priceInTicks: z.number().int(),
  lastValidSlot: z.number().int(),
  matchLimit: z.number().int(),
  minBaseLotsToFill: z.number().int(),
});

export const zFill = z.object({
  side: zSide,
  size: zQuantity,
  price: zQuantity,
  baseIn: zQuantity,
  baseOut: zQuantity,
  quoteIn: zQuantity,
  quoteOut: zQuantity,
  preCollateral: zQuantity,
  postCollateral: zQuantity,
  preFree: zQuantity,
  postFree: zQuantity,
  preMaint: zQuantity,
  postMaint: zQuantity,
  liquidatable: z.boolean(),
  drop: zQuantity,
  riskReducing: z.boolean(),
  stateException: z.boolean(),
  ordersUsed: zQuantity,
  lastSlot: zQuantity,
});

export const zRefusal = z.object({
  code: z.number().int().nullable(),
  name: z.string(),
  rule: z.string().nullable(),
  actual: zQuantity.nullable(),
  limit: zQuantity.nullable(),
  suggestion: z.string(),
  message: z.string(),
});

export const zState = z.object({
  traderBytesUnchanged: z.boolean(),
  mandateBytesUnchanged: z.boolean(),
  positionUnchanged: z.boolean(),
  marginUnchanged: z.boolean(),
  mandateCountersUnchanged: z.boolean(),
  ordersUsedBefore: zQuantity,
  ordersUsedAfter: zQuantity,
  lastOrderSlotBefore: zQuantity,
  lastOrderSlotAfter: zQuantity,
  paused: z.boolean(),
});

export const zOrderResponse = z.object({
  ok: z.boolean(),
  sessionId: z.string(),
  execution: zExecution,
  accepted: z.boolean(),
  order: zOrderEcho,
  pre: zMargin,
  post: zMargin,
  postPosition: zPosition.nullable(),
  fill: zFill.nullable(),
  refusal: zRefusal.nullable(),
  state: zState,
  logs: z.array(z.string()),
});

export const zSessionResponse = z.object({
  ok: z.boolean(),
  session: zSessionInfo,
  limits: zLimitsResponse,
  margin: zMarginResponse,
  position: zPositionResponse,
});

export const zMandateStatusResponse = z.object({
  ok: z.boolean(),
  sessionId: z.string(),
  execution: zExecution,
  paused: z.boolean(),
  mandate: zMandate,
});

export const zCloseResponse = z.object({
  ok: z.boolean(),
  sessionId: z.string(),
  execution: zExecution,
  closed: z.boolean(),
  owner: z.string(),
  traderAccount: z.string(),
  mandate: zMandate,
});

export const zResetResponse = z.object({
  ok: z.boolean(),
  reset: z.boolean(),
  session: zSessionInfo,
  limits: zLimitsResponse,
  margin: zMarginResponse,
  position: zPositionResponse,
});

export const zArtifactInfo = z.object({
  name: z.string(),
  programId: z.string(),
  file: z.string(),
  bytes: z.number().int(),
  sha256: z.string(),
  expectedSha256: z.string(),
  matchesExpected: z.boolean(),
});

export const zFixtureInfo = z.object({
  name: z.string(),
  source: z.string(),
  commit: z.string(),
  sha256: z.string(),
});

export const zVersions = z.object({
  solanaCli: z.string(),
  cargoBuildSbf: z.string(),
  rustc: z.string(),
  cargo: z.string(),
  phoenixRise: z.string(),
  litesvm: z.string(),
  sandbox: z.string(),
});

export const zHealth = z.object({
  ok: z.boolean(),
  /** Fail-closed readiness flag (newer sandboxes); absent on older builds. */
  executionReady: z.boolean().optional(),
  service: z.string(),
  execution: zExecution,
  versions: zVersions,
  fixture: zFixtureInfo,
  artifacts: z.array(zArtifactInfo),
  sessions: z.number().int(),
  maxSessions: z.number().int(),
});

export const zApiError = z.object({
  ok: z.literal(false),
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});

export type Preset = z.infer<typeof zPreset>;
export type Side = z.infer<typeof zSide>;
export type ExecutionOutcome = z.infer<typeof zExecutionOutcome>;
export type Execution = z.infer<typeof zExecution>;
export type Market = z.infer<typeof zMarket>;
export type SessionInfo = z.infer<typeof zSessionInfo>;
export type Mandate = z.infer<typeof zMandate>;
export type Margin = z.infer<typeof zMargin>;
export type Position = z.infer<typeof zPosition>;
export type LimitsResponse = z.infer<typeof zLimitsResponse>;
export type MarginResponse = z.infer<typeof zMarginResponse>;
export type PositionResponse = z.infer<typeof zPositionResponse>;
export type OrderEcho = z.infer<typeof zOrderEcho>;
export type Fill = z.infer<typeof zFill>;
export type Refusal = z.infer<typeof zRefusal>;
export type StateComparison = z.infer<typeof zState>;
export type OrderResponse = z.infer<typeof zOrderResponse>;
export type SessionResponse = z.infer<typeof zSessionResponse>;
export type MandateStatusResponse = z.infer<typeof zMandateStatusResponse>;
export type CloseResponse = z.infer<typeof zCloseResponse>;
export type ResetResponse = z.infer<typeof zResetResponse>;
export type ArtifactInfo = z.infer<typeof zArtifactInfo>;
export type FixtureInfo = z.infer<typeof zFixtureInfo>;
export type Versions = z.infer<typeof zVersions>;
export type Health = z.infer<typeof zHealth>;

export interface CreateSessionRequest {
  preset: Preset;
}

export interface OrderRequest {
  side: Side;
  numBaseLots: number;
  priceInTicks: string;
  lastValidSlot?: number;
  matchLimit?: number;
  minBaseLotsToFill?: number;
}

