import { type NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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

/**
 * Transport-only proxy to the Rust sandbox. It forwards exactly one allowlisted
 * route, the x-session-id capability header and the JSON body. It never logs
 * headers or session IDs and adds no business logic.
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
  const incomingUrl = new URL(request.url);
  const upstream = new URL(`${base}/${route}`);
  upstream.search = incomingUrl.search;

  const headers = new Headers({ accept: "application/json" });
  const sessionId = request.headers.get("x-session-id");
  if (sessionId) headers.set("x-session-id", sessionId);
  const contentType = request.headers.get("content-type");
  if (contentType) headers.set("content-type", contentType);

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
      signal: AbortSignal.timeout(30_000),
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
