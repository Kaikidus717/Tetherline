import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { ApiError } from "@/lib/api";
import { apiRequest } from "@/lib/api/client";
import { friendlyErrorMessage, isBusyError } from "@/lib/api/errors";
import { deriveWarmupState } from "@/lib/warmup";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("warm-up state machine", () => {
  it("stays hidden until two seconds have elapsed", () => {
    expect(
      deriveWarmupState({ ready: false, executionReady: undefined, isError: false, elapsedSeconds: 1 }),
    ).toBe("hidden");
    expect(
      deriveWarmupState({ ready: false, executionReady: undefined, isError: false, elapsedSeconds: 2 }),
    ).toBe("warming");
  });

  it("hides when the sandbox is execution-ready", () => {
    expect(
      deriveWarmupState({ ready: true, executionReady: true, isError: false, elapsedSeconds: 30 }),
    ).toBe("hidden");
  });

  it("shows provenance invalid immediately and never downgrades it", () => {
    expect(
      deriveWarmupState({ ready: true, executionReady: false, isError: false, elapsedSeconds: 1 }),
    ).toBe("invalid");
    expect(
      deriveWarmupState({ ready: false, executionReady: false, isError: true, elapsedSeconds: 120 }),
    ).toBe("invalid");
  });

  it("turns a persistent error into the replay fallback only after 90 seconds", () => {
    expect(
      deriveWarmupState({ ready: false, executionReady: undefined, isError: true, elapsedSeconds: 89 }),
    ).toBe("warming");
    expect(
      deriveWarmupState({ ready: false, executionReady: undefined, isError: true, elapsedSeconds: 90 }),
    ).toBe("failed");
  });
});

describe("busy error copy", () => {
  it("humanises session capacity and rate limits", () => {
    expect(friendlyErrorMessage(new ApiError("too_many_sessions", "no capacity", 429))).toBe(
      "The demo is busy, retry in a moment.",
    );
    expect(friendlyErrorMessage(new ApiError("rate_limited", "slow down", 429))).toBe(
      "The demo is busy, retry in a moment.",
    );
    expect(isBusyError(new ApiError("rate_limited", "slow", 429))).toBe(true);
    expect(isBusyError(new ApiError("invalid_request", "bad", 400))).toBe(false);
  });

  it("reads Retry-After into the error copy", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({ ok: false, error: { code: "rate_limited", message: "slow down" } }),
        { status: 429, headers: { "content-type": "application/json", "retry-after": "12" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const error = await apiRequest("health", z.object({}), { retries: 0 }).then(
      () => null,
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(ApiError);
    const apiError = error as ApiError;
    expect(apiError.details).toEqual({ retryAfterSeconds: 12 });
    expect(friendlyErrorMessage(apiError)).toBe("The demo is busy, retry in 12s.");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
