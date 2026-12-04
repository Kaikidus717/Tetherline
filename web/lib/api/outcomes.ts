import { ApiError } from "./client";

const AMBIGUOUS_CODES = new Set([
  "timeout",
  "session_timeout",
  "sandbox_unreachable",
  "invalid_response",
  "http_error",
  "internal_error",
]);

/**
 * A committing execution whose response never arrived. The order may have
 * committed, so the client must reconcile with the original operation id
 * instead of submitting a new order.
 *
 * Definite 4xx answers (validation, idempotency conflict, rate limit, expired
 * session) are not ambiguous: the server produced an authoritative outcome.
 */
export function isAmbiguousExecutionError(error: ApiError): boolean {
  if (typeof error.status === "number") {
    if (error.status >= 500) return true;
    if (error.status >= 400) return false;
  }
  return AMBIGUOUS_CODES.has(error.code);
}

/** One stable id per intended order; reused for every reconciliation attempt. */
export function newOperationId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `op-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}
