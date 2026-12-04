import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET, POST } from "@/app/api/sandbox/[...path]/route";

const REMOTE = "https://sandbox.example.test";
const SECRET = "server-side-secret";

type Captured = { url: string; init: RequestInit | undefined };

function request(
  path: string,
  init: { method: "GET" | "POST"; headers?: Record<string, string>; body?: string } = {
    method: "GET",
  },
) {
  return new NextRequest(`http://localhost:3000/api/sandbox/${path}`, {
    method: init.method,
    headers: init.headers,
    body: init.body,
  });
}

async function invoke(
  handler: typeof GET,
  requestPath: string,
  init: { method: "GET" | "POST"; headers?: Record<string, string>; body?: string },
) {
  return handler(request(requestPath, init), {
    params: Promise.resolve({ path: [requestPath] }),
  });
}

let fetchMock: ReturnType<typeof vi.fn>;
let captured: Captured[];

beforeEach(() => {
  captured = [];
  fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    captured.push({ url: String(input), init });
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("SANDBOX_API_URL", REMOTE);
  vi.stubEnv("SANDBOX_AUTH_TOKEN", SECRET);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function upstreamHeaders(call: Captured): Headers {
  return new Headers(call.init?.headers);
}

describe("sandbox proxy service authentication", () => {
  it("injects the server secret and never forwards a browser AUTHORIZATION header", async () => {
    const response = await invoke(POST, "session", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer browser-supplied",
        "x-session-id": "s-123",
      },
      body: JSON.stringify({ preset: "default" }),
    });

    expect(response.status).toBe(200);
    expect(captured).toHaveLength(1);
    const headers = upstreamHeaders(captured[0]);
    expect(headers.get("authorization")).toBe(`Bearer ${SECRET}`);
    expect(headers.get("x-session-id")).toBe("s-123");
    expect(captured[0].url).toBe(`${REMOTE}/session`);
  });

  it("forwards the Idempotency-Key on /place only", async () => {
    await invoke(POST, "place", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": "op-abc" },
      body: JSON.stringify({ side: "bid" }),
    });
    expect(upstreamHeaders(captured[0]).get("idempotency-key")).toBe("op-abc");

    await invoke(POST, "simulate", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": "op-abc" },
      body: JSON.stringify({ side: "bid" }),
    });
    expect(upstreamHeaders(captured[1]).get("idempotency-key")).toBeNull();
  });

  it("fails safely when the secret is absent for a remote sandbox, but leaves health reachable", async () => {
    vi.stubEnv("SANDBOX_AUTH_TOKEN", "");

    const health = await invoke(GET, "health", { method: "GET" });
    expect(health.status).toBe(200);
    expect(upstreamHeaders(captured[0]).get("authorization")).toBeNull();

    const session = await invoke(POST, "session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ preset: "default" }),
    });
    expect(session.status).toBe(503);
    const payload = (await session.json()) as { error: { code: string } };
    expect(payload.error.code).toBe("sandbox_auth_unconfigured");
    expect(captured).toHaveLength(1);
  });

  it("permits unauthenticated loopback development", async () => {
    vi.stubEnv("SANDBOX_API_URL", "http://127.0.0.1:8787");
    vi.stubEnv("SANDBOX_AUTH_TOKEN", "");

    const response = await invoke(POST, "session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ preset: "default" }),
    });
    expect(response.status).toBe(200);
    expect(upstreamHeaders(captured[0]).get("authorization")).toBeNull();
  });

  it("rewrites X-Forwarded-For from the trusted platform header", async () => {
    await invoke(GET, "limits", {
      method: "GET",
      headers: {
        "x-session-id": "s-1",
        "x-real-ip": "203.0.113.9",
        "x-forwarded-for": "10.9.9.9",
      },
    });
    expect(upstreamHeaders(captured[0]).get("x-forwarded-for")).toBe("203.0.113.9");
  });

  it("prefixes the Vercel forwarding header when present", async () => {
    await invoke(GET, "limits", {
      method: "GET",
      headers: {
        "x-session-id": "s-1",
        "x-vercel-forwarded-for": "198.51.100.7, 10.0.0.1",
        "x-real-ip": "203.0.113.9",
      },
    });
    expect(upstreamHeaders(captured[0]).get("x-forwarded-for")).toBe("198.51.100.7");
  });

  it("keeps the route allowlist", async () => {
    const response = await invoke(POST, "deploy", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    expect(response.status).toBe(405);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("passes an upstream 401 through untouched", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ ok: false, error: { code: "unauthorized", message: "denied" } }),
        { status: 401, headers: { "content-type": "application/json" } },
      ),
    );
    const response = await invoke(GET, "limits", {
      method: "GET",
      headers: { "x-session-id": "s-1" },
    });
    expect(response.status).toBe(401);
    const payload = (await response.json()) as { error: { code: string } };
    expect(payload.error.code).toBe("unauthorized");
  });
});
