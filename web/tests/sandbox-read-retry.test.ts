import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { apiRequest } from "@/lib/api/client";
import { ApiError, isWarmingError } from "@/lib/api";

const schema = z.object({ ok: z.boolean() });

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("sandbox read retry policy", () => {
  it("retries a safe GET once after a transient 503", async () => {
    let calls = 0;
    const fetchMock = vi.fn(async () => {
      calls += 1;
      return calls === 1
        ? json(503, { ok: false, error: { code: "sandbox_unreachable", message: "cold" } })
        : json(200, { ok: true });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await apiRequest("health", schema, { method: "GET" });

    expect(result.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("never retries a mutating POST", async () => {
    const fetchMock = vi.fn(async () => json(503, { ok: false, error: { code: "unavailable", message: "x" } }));
    vi.stubGlobal("fetch", fetchMock);

    const error = await apiRequest("place", schema, { method: "POST", body: {} }).then(
      () => null,
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(ApiError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not retry a definite 4xx answer", async () => {
    const fetchMock = vi.fn(async () =>
      json(409, { ok: false, error: { code: "idempotency_conflict", message: "different payload" } }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const error = await apiRequest("place", schema, {
      method: "POST",
      body: {},
      idempotencyKey: "op-1",
    }).then(
      () => null,
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe("idempotency_conflict");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("classifies a timeout/unreachable health failure as warming", () => {
    expect(isWarmingError(new ApiError("timeout", "no response"))).toBe(true);
    expect(isWarmingError(new ApiError("sandbox_unreachable", "down"))).toBe(true);
    expect(isWarmingError(new ApiError("provenance_invalid", "bad", 503))).toBe(false);
    expect(isWarmingError(new ApiError("rate_limited", "slow", 429))).toBe(false);
  });
});
