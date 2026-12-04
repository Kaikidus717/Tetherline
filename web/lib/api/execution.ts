import { apiRequest } from "./client";
import {
  zOrderResponse,
  type OrderRequest,
  type OrderResponse,
} from "./schemas";

export function simulateOrder(
  sessionId: string,
  request: OrderRequest,
): Promise<OrderResponse> {
  return apiRequest("simulate", zOrderResponse, {
    method: "POST",
    body: request,
    sessionId,
  });
}

export function placeOrder(
  sessionId: string,
  request: OrderRequest,
  operationId: string,
): Promise<OrderResponse> {
  return apiRequest("place", zOrderResponse, {
    method: "POST",
    body: request,
    sessionId,
    idempotencyKey: operationId,
  });
}
