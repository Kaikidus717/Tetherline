import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ExecutionEvidencePanel } from "@/components/execution/execution-evidence-panel";
import {
  ApiError,
  isAmbiguousExecutionError,
  newOperationId,
  placeOrder,
  type OrderRequest,
} from "@/lib/api";

const order: OrderRequest = {
  side: "bid",
  numBaseLots: 5,
  priceInTicks: "100500",
  matchLimit: 10,
  minBaseLotsToFill: 1,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("execution operation ids", () => {
  it("mints a unique id per intended order", () => {
    const ids = new Set(Array.from({ length: 32 }, () => newOperationId()));
    expect(ids.size).toBe(32);
  });

  it("classifies ambiguous transport failures separately from definite answers", () => {
    expect(isAmbiguousExecutionError(new ApiError("timeout", "no response"))).toBe(true);
    expect(isAmbiguousExecutionError(new ApiError("sandbox_unreachable", "down"))).toBe(true);
    expect(isAmbiguousExecutionError(new ApiError("http_error", "bad gateway", 504))).toBe(true);
    expect(isAmbiguousExecutionError(new ApiError("invalid_response", "unparseable", 502))).toBe(
      true,
    );
    expect(
      isAmbiguousExecutionError(new ApiError("idempotency_conflict", "conflict", 409)),
    ).toBe(false);
    expect(isAmbiguousExecutionError(new ApiError("rate_limited", "slow down", 429))).toBe(false);
    expect(isAmbiguousExecutionError(new ApiError("invalid_request", "bad", 400))).toBe(false);
  });

  it("reuses the same Idempotency-Key for every reconciliation attempt", async () => {
    const calls: Headers[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        calls.push(new Headers(init?.headers));
        // Any body works here: the test asserts the request header contract.
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }),
    );

    await placeOrder("s-abc", order, "op-fixed").catch(() => undefined);
    await placeOrder("s-abc", order, "op-fixed").catch(() => undefined);

    expect(calls).toHaveLength(2);
    expect(calls[0].get("idempotency-key")).toBe("op-fixed");
    expect(calls[1].get("idempotency-key")).toBe("op-fixed");
    expect(calls[0].get("x-session-id")).toBe("s-abc");
  });

  it("shows an explicit outcome-unknown state and reconciles with the stored id", () => {
    const onReconcile = vi.fn();
    render(
      <ExecutionEvidencePanel
        session={null}
        simulation={null}
        execution={null}
        lastError={null}
        position={undefined}
        outcomeUnknown
        onReconcile={onReconcile}
        reconciling={false}
      />,
    );

    expect(screen.getByText("Outcome unknown — reconciling")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reconcile execution" }));
    expect(onReconcile).toHaveBeenCalledTimes(1);
  });

  it("does not claim an unknown state without an ambiguous outcome", () => {
    render(
      <ExecutionEvidencePanel
        session={null}
        simulation={null}
        execution={null}
        lastError={null}
        position={undefined}
      />,
    );
    expect(screen.queryByText(/Outcome unknown/i)).toBeNull();
  });
});
