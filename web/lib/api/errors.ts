import { ApiError } from "./client";

function retryAfterSeconds(error: ApiError): number | undefined {
  const details = error.details as { retryAfterSeconds?: number } | undefined;
  const seconds = details?.retryAfterSeconds;
  return typeof seconds === "number" && seconds > 0 ? seconds : undefined;
}

/** Human-readable copy for the two hosting limits a judge can actually hit. */
export function isBusyError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.code === "too_many_sessions" ||
      error.code === "rate_limited" ||
      error.status === 429)
  );
}

export function friendlyErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return "The sandbox request failed.";
  if (error.code === "too_many_sessions") {
    return "The demo is busy, retry in a moment.";
  }
  if (isBusyError(error)) {
    const seconds = retryAfterSeconds(error);
    return seconds
      ? `The demo is busy, retry in ${seconds}s.`
      : "The demo is busy, retry in a moment.";
  }
  return error.message;
}
