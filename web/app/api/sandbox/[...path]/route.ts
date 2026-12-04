import { type NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Vercel Hobby allows up to 300 s per function (fluid compute). We use a 120 s
// budget so a cold Render free instance (~60 s boot) can complete its first
// request; the upstream fetch stops at 100 s so this route returns its own
// structured error before the platform terminates it.
export const maxDuration = 120;

const UPSTREAM_TIMEOUT_MS = 100_000;

const GET_ROUTES = new Set(["health", "limits", "margin", "position"]);
const POST_ROUTES = new Set([
  "session",
  "simulate",
  "place",
  "pause",
  "resume",
  "close",
  "reset",
]);

type RouteContext = { params: Promise<{ path: string[] }> };

function errorResponse(status: number, code: string, message: string) {
  return Response.json({ ok: false, error: { code, message } }, { status });
}

function isLoopback(hostname: string): boolean {
  return (
    hostname === "127.0.0.1" ||
    hostname === "localhost" ||
    hostname === "::1" ||
    hostname === "[::1]"
  );
}

/**
 * Trusted client address for the sandbox rate limiter. Vercel sets
 * `x-vercel-forwarded-for` / `x-real-ip` at the edge; `x-forwarded-for` is only a
 * fallback and is rewritten rather than forwarded verbatim, so a browser cannot
 * choose the rate-limit bucket.
 */
function trustedClientIp(request: NextRequest): string | null {
  const vercel = request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  if (vercel) return vercel;
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real;
  const chain = request.headers.get("x-forwarded-for");
  if (!chain) return null;
  const hops = chain
    .split(",")
    .map((hop) => hop.trim())
    .filter(Boolean);
  return hops.length > 0 ? hops[hops.length - 1] : null;
}

/**
 * Transport-only proxy to the Rust sandbox. It forwards exactly one allowlisted
 * route, the x-session-id capability header, the Idempotency-Key header for
 * committing executions and the JSON body. It never logs headers or session IDs
 * and adds no business logic.
 *
 * Authentication: SANDBOX_AUTH_TOKEN is read only on the server and injected as
 * `Authorization: Bearer <token>` on every upstream request. A browser-supplied
 * Authorization header is never forwarded. When the secret is absent the proxy
 * refuses non-health calls to a non-loopback sandbox instead of silently
 * forwarding an unauthenticated request.
 */
async function proxy(request: NextRequest, context: RouteContext) {
  const { path } = await context.params;
  if (path.length !== 1) {
    return errorResponse(404, "not_found", "Unknown sandbox route.");
  }
  const route = path[0];
  const isGet = request.method === "GET";
  const allowed = isGet ? GET_ROUTES : POST_ROUTES;
  if (!allowed.has(route)) {
    return errorResponse(405, "method_not_allowed", "Sandbox route does not accept this method.");
  }

  const base = (process.env.SANDBOX_API_URL ?? "http://127.0.0.1:8787").replace(
    /\/+$/,
    "",
  );
  const baseUrl = new URL(base);
  const incomingUrl = new URL(request.url);
  const upstream = new URL(`${base}/${route}`);
  upstream.search = incomingUrl.search;

  const headers = new Headers({ accept: "application/json" });
  const sessionId = request.headers.get("x-session-id");
  if (sessionId) headers.set("x-session-id", sessionId);
  const contentType = request.headers.get("content-type");
  if (contentType) headers.set("content-type", contentType);
  if (route === "place") {
    const idempotencyKey = request.headers.get("idempotency-key");
    if (idempotencyKey) headers.set("idempotency-key", idempotencyKey);
  }
  const clientIp = trustedClientIp(request);
  if (clientIp) headers.set("x-forwarded-for", clientIp);

  const authToken = process.env.SANDBOX_AUTH_TOKEN?.trim();
  if (authToken) {
    headers.set("authorization", `Bearer ${authToken}`);
  } else if (!isLoopback(baseUrl.hostname) && route !== "health") {
    // Fail safely: never forward an unauthenticated request to a public sandbox
    // that was configured to require service authentication.
    return errorResponse(
      503,
      "sandbox_auth_unconfigured",
      "Server-to-server sandbox authentication is not configured.",
    );
  }

  let body: ArrayBuffer | undefined;
  if (!isGet) {
    body = await request.arrayBuffer();
  }

  let response: Response;
  try {
    response = await fetch(upstream, {
      method: request.method,
      headers,
      body,
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch {
    return errorResponse(
      503,
      "sandbox_unreachable",
      "The sandbox service is unavailable.",
    );
  }

  const responseHeaders = new Headers({
    "cache-control": "no-store",
    "content-type":
      response.headers.get("content-type") ?? "application/json; charset=utf-8",
  });
  return new Response(response.body, {
    status: response.status,
    headers: responseHeaders,
  });
}

export { proxy as GET, proxy as POST };
