import type { ZodType } from "zod";

import { zApiError } from "./schemas";

const BASE_PATH = "/api/sandbox";
// Transport policy (2026-12-04):
// - The Vercel proxy allows 100 s upstream (120 s function budget) so a cold
//   Render free instance (~60 s boot) can complete a first request.
// - The browser waits 65 s: long enough for a warm/cold start to answer, short
//   enough that an ambiguous commit becomes visible quickly.
// - Safe GETs retry once with full-jitter backoff. Mutations NEVER retry here;
//   an ambiguous commit must be reconciled with its original operation id.
const TIMEOUT_MS = 65_000;
const READ_ATTEMPTS = 2;
const RETRY_BASE_MS = 500;
const SESSION_ERROR_CODES = new Set([
  "session_not_found",
  "session_expired",
  "session_timeout",
]);

export class ApiError extends Error {
  readonly code: string;
  readonly status?: number;
  readonly details?: unknown;

  constructor(code: string, message: string, status?: number, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

interface RequestOptions {
  method?: "GET" | "POST";
  body?: unknown;
  sessionId?: string;
  /** Stable id for a committing operation; reused verbatim for reconciliation. */
  idempotencyKey?: string;
  /** GET retry budget. Health uses 0 and lets the query layer back off. */
  retries?: number;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Transient GET failures only: timeout, network, malformed 5xx payloads, 5xx. */
function isTransientReadFailure(error: ApiError): boolean {
  if (typeof error.status === "number") {
    return error.status >= 500;
  }
  return (
    error.code === "timeout" ||
    error.code === "sandbox_unreachable" ||
    error.code === "invalid_response"
  );
}

/**
 * Centralised sandbox transport. It never logs headers, bodies or session IDs.
 * A same-origin Next route forwards to the server-side SANDBOX_API_URL.
 */
export async function apiRequest<T>(
  path: string,
  schema: ZodType<T>,
  options: RequestOptions = {},
): Promise<T> {
  const method = options.method ?? "GET";
  const attempts =
    method === "GET"
      ? options.retries === undefined
        ? READ_ATTEMPTS
        : 1 + Math.max(0, options.retries)
      : 1;
  let lastError: ApiError | undefined;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await requestOnce(path, schema, options);
    } catch (error) {
      const normalized =
        error instanceof ApiError
          ? error
          : new ApiError("unknown", "The sandbox request failed.");
      lastError = normalized;
      if (attempt === attempts || !isTransientReadFailure(normalized)) {
        throw normalized;
      }
      // AWS full-jitter: random in [0, base * 2^(attempt-1)].
      await sleep(Math.random() * RETRY_BASE_MS * 2 ** (attempt - 1));
    }
  }

  throw lastError ?? new ApiError("unknown", "The sandbox request failed.");
}

async function requestOnce<T>(
  path: string,
  schema: ZodType<T>,
  options: RequestOptions,
): Promise<T> {
  const headers = new Headers({ accept: "application/json" });
  if (options.body !== undefined) {
    headers.set("content-type", "application/json");
  }
  if (options.sessionId) {
    headers.set("x-session-id", options.sessionId);
  }
  if (options.idempotencyKey) {
    headers.set("idempotency-key", options.idempotencyKey);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(`${BASE_PATH}/${path}`, {
      method: options.method ?? "GET",
      headers,
      body:
        options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
      cache: "no-store",
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new ApiError("timeout", "The sandbox did not respond in time.");
    }
    throw new ApiError(
      "sandbox_unreachable",
      "The sandbox service is unavailable. If it is starting, retry in a moment.",
    );
  } finally {
    clearTimeout(timeout);
  }

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text) as unknown;
    } catch {
      throw new ApiError(
        "invalid_response",
        "The sandbox returned a response that is not valid JSON.",
        response.status,
      );
    }
  }

  if (!response.ok) {
    const parsedError = zApiError.safeParse(payload);
    if (parsedError.success) {
      const { code, message } = parsedError.data.error;
      const safeMessage = SESSION_ERROR_CODES.has(code)
        ? "The sandbox session is no longer active. Start a new session."
        : message;
      const retryAfterHeader = response.headers.get("retry-after");
      const retryAfterSeconds = retryAfterHeader
        ? Math.min(Number.parseInt(retryAfterHeader, 10) || 0, 60)
        : undefined;
      throw new ApiError(
        code,
        safeMessage,
        response.status,
        retryAfterSeconds ? { retryAfterSeconds } : undefined,
      );
    }
    throw new ApiError(
      "http_error",
      `The sandbox request failed with HTTP ${response.status}.`,
      response.status,
    );
  }

  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    throw new ApiError(
      "invalid_response",
      "The sandbox returned an unexpected response shape.",
      response.status,
      {
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.map(String).join("."),
          message: issue.message,
        })),
      },
    );
  }

  return parsed.data;
}
