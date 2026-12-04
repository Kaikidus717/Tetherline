import type { ZodType } from "zod";

import { zApiError } from "./schemas";

const BASE_PATH = "/api/sandbox";
// The Vercel proxy caps upstream work at 58 s (maxDuration 60). The browser
// waits slightly longer so it receives the proxy's structured error instead of
// aborting first. A first request through a cold Render instance can take ~50 s.
const TIMEOUT_MS = 65_000;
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
      throw new ApiError(code, safeMessage, response.status);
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
