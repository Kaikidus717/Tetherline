import { apiRequest } from "./client";
import {
  zLimitsResponse,
  zMarginResponse,
  zPositionResponse,
  type LimitsResponse,
  type MarginResponse,
  type PositionResponse,
} from "./schemas";

export function getLimits(sessionId: string): Promise<LimitsResponse> {
  return apiRequest("limits", zLimitsResponse, { sessionId });
}

export function getMargin(sessionId: string): Promise<MarginResponse> {
  return apiRequest("margin", zMarginResponse, { sessionId });
}

export function getPosition(
  sessionId: string,
  assetId?: number,
): Promise<PositionResponse> {
  const query = assetId === undefined ? "" : `?assetId=${assetId}`;
  return apiRequest(`position${query}`, zPositionResponse, { sessionId });
}
