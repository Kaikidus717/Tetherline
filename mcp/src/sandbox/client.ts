/**
 * Transport for the sandbox-backed MCP adapter. The sandbox is a local HTTP
 * service (LiteSVM); session-scoped endpoints identify the session with the
 * `x-session-id` header, mirroring the web terminal's client.
 */
export class SandboxHttpError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = "SandboxHttpError";
    this.code = code;
    this.status = status;
  }
}

export interface SandboxRequestOptions {
  sessionId?: string;
  body?: unknown;
  /** Stable caller-supplied operation id for a committing `POST /place`. */
  idempotencyKey?: string;
}

export class SandboxClient {
  constructor(
    private readonly baseUrl: string,
    private readonly timeoutMs = 30_000,
  ) {}

  async request<T>(
    method: "GET" | "POST",
    path: string,
    options: SandboxRequestOptions = {},
  ): Promise<T> {
    const headers = new Headers({ accept: "application/json" });
    if (options.body !== undefined) headers.set("content-type", "application/json");
    if (options.sessionId) headers.set("x-session-id", options.sessionId);
    if (options.idempotencyKey) headers.set("idempotency-key", options.idempotencyKey);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: controller.signal,
        cache: "no-store",
      });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new SandboxHttpError("timeout", "The sandbox did not respond in time.", 0);
      }
      throw new SandboxHttpError(
        "sandbox_unreachable",
        `The sandbox is unreachable at ${this.baseUrl}. Start it with tools/sandbox.sh and retry.`,
        0,
      );
    } finally {
      clearTimeout(timer);
    }

    const text = await response.text();
    let payload: unknown = null;
    if (text) {
      try {
        payload = JSON.parse(text) as unknown;
      } catch {
        throw new SandboxHttpError(
          "invalid_response",
          "The sandbox returned a response that is not valid JSON.",
          response.status,
        );
      }
    }

    if (!response.ok) {
      const errorBody = payload as { error?: { code?: string; message?: string } } | null;
      throw new SandboxHttpError(
        errorBody?.error?.code ?? "http_error",
        errorBody?.error?.message ?? `The sandbox request failed with HTTP ${response.status}.`,
        response.status,
      );
    }

    return payload as T;
  }
}
