import { afterEach, describe, expect, it, vi } from "vitest";

import { SandboxClient, SandboxHttpError } from "../src/sandbox/client.js";

const BASE = "http://sandbox.test";

function json(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

function healthy() {
  return json(200, { ok: true, executionReady: true });
}

function route(fetchMock: ReturnType<typeof vi.fn>, path: string) {
  return fetchMock.mock.calls.filter(([url]) => String(url).endsWith(path));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("MCP sandbox transport reliability", () => {
  it("retries a safe GET once after a transient 503", async () => {
    let limitsCalls = 0;
    const fetchMock = vi.fn(async (url: RequestInfo | URL) => {
      const target = String(url);
      if (target.endsWith("/health")) return healthy();
      if (target.endsWith("/limits")) {
        limitsCalls += 1;
        if (limitsCalls === 1) return json(503, { error: { code: "unavailable", message: "cold" } });
        return json(200, { ok: true, mandate: { ordersUsed: "0" } });
      }
      throw new Error(`unexpected ${target}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const client = new SandboxClient(BASE, 5_000);
    const result = await client.request<{ mandate: { ordersUsed: string } }>("GET", "/limits", {
      sessionId: "s-abc",
    });

    expect(result.mandate.ordersUsed).toBe("0");
    expect(route(fetchMock, "/health")).toHaveLength(1);
    expect(route(fetchMock, "/limits")).toHaveLength(2);
  });

  it("never retries a mutating POST and reports an unknown outcome", async () => {
    const fetchMock = vi.fn(async (url: RequestInfo | URL) => {
      const target = String(url);
      if (target.endsWith("/health")) return healthy();
      return json(503, { error: { code: "unavailable", message: "proxy lost the response" } });
    });
    vi.stubGlobal("fetch", fetchMock);

    const client = new SandboxClient(BASE, 5_000);
    const error = await client
      .request("POST", "/place", { sessionId: "s-abc", idempotencyKey: "op-1", body: {} })
      .then(
        () => null,
        (caught: unknown) => caught,
      );

    expect(error).toBeInstanceOf(SandboxHttpError);
    const httpError = error as SandboxHttpError;
    expect(httpError.code).toBe("outcome_unknown");
    expect(httpError.outcomeUnknown).toBe(true);
    expect(httpError.retryable).toBe(false);
    expect(route(fetchMock, "/place")).toHaveLength(1);
  });

  it("fails fast with sandbox_warming when the readiness probe times out", async () => {
    const fetchMock = vi.fn(async () => {
      const aborted = new Error("aborted");
      aborted.name = "AbortError";
      throw aborted;
    });
    vi.stubGlobal("fetch", fetchMock);

    const client = new SandboxClient(BASE, 5_000);
    const error = await client.request("GET", "/limits", { sessionId: "s-abc" }).then(
      () => null,
      (caught: unknown) => caught,
    );

    const httpError = error as SandboxHttpError;
    expect(httpError.code).toBe("sandbox_warming");
    expect(httpError.retryable).toBe(true);
    expect(httpError.retryAfterMs).toBeGreaterThan(0);
    expect(route(fetchMock, "/limits")).toHaveLength(0);
    expect(route(fetchMock, "/health")).toHaveLength(1);
  });

  it("health itself returns a clear warming response instead of hanging", async () => {
    const fetchMock = vi.fn(async () => {
      const aborted = new Error("aborted");
      aborted.name = "AbortError";
      throw aborted;
    });
    vi.stubGlobal("fetch", fetchMock);

    const client = new SandboxClient(BASE, 5_000);
    const error = await client.request("GET", "/health").then(
      () => null,
      (caught: unknown) => caught,
    );

    const httpError = error as SandboxHttpError;
    expect(httpError.code).toBe("sandbox_warming");
    expect(httpError.retryAfterMs).toBeGreaterThan(0);
    expect(route(fetchMock, "/health")).toHaveLength(1);
  });

  it("trusts a recent readiness probe for 10 seconds", async () => {
    const fetchMock = vi.fn(async (url: RequestInfo | URL) => {
      const target = String(url);
      if (target.endsWith("/health")) return healthy();
      return json(200, { ok: true });
    });
    vi.stubGlobal("fetch", fetchMock);

    const client = new SandboxClient(BASE, 5_000);
    await client.request("GET", "/limits", { sessionId: "s-abc" });
    await client.request("GET", "/margin", { sessionId: "s-abc" });

    expect(route(fetchMock, "/health")).toHaveLength(1);
    expect(route(fetchMock, "/limits")).toHaveLength(1);
    expect(route(fetchMock, "/margin")).toHaveLength(1);
  });

  it("does not retry a 429 and surfaces Retry-After", async () => {
    const fetchMock = vi.fn(async (url: RequestInfo | URL) => {
      const target = String(url);
      if (target.endsWith("/health")) return healthy();
      return json(
        429,
        { error: { code: "rate_limited", message: "slow down" } },
        { "retry-after": "60" },
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const client = new SandboxClient(BASE, 5_000);
    const error = await client.request("GET", "/limits", { sessionId: "s-abc" }).then(
      () => null,
      (caught: unknown) => caught,
    );

    const httpError = error as SandboxHttpError;
    expect(httpError.code).toBe("rate_limited");
    expect(httpError.retryable).toBe(false);
    expect(httpError.retryAfterMs).toBe(60_000);
    expect(route(fetchMock, "/limits")).toHaveLength(1);
  });
});
