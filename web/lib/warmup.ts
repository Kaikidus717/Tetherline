export type WarmupState = "hidden" | "warming" | "invalid" | "failed";

/**
 * Pure state machine for the global sandbox status strip.
 *
 * - provenance invalid is always shown immediately (fail-closed);
 * - a ready sandbox hides the strip;
 * - otherwise it appears after 2 s and turns into a failure with the recorded
 *   replay fallback after 90 s.
 */
export function deriveWarmupState({
  ready,
  executionReady,
  isError,
  elapsedSeconds,
  showAfterSeconds = 2,
  failureAfterSeconds = 90,
}: {
  ready: boolean;
  executionReady: boolean | undefined;
  isError: boolean;
  elapsedSeconds: number;
  showAfterSeconds?: number;
  failureAfterSeconds?: number;
}): WarmupState {
  if (executionReady === false) return "invalid";
  if (ready) return "hidden";
  if (isError && elapsedSeconds >= failureAfterSeconds) return "failed";
  if (elapsedSeconds >= showAfterSeconds) return "warming";
  return "hidden";
}
