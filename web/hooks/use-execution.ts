"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import {
  ApiError,
  isAmbiguousExecutionError,
  newOperationId,
  placeOrder,
  simulateOrder,
  type OrderRequest,
  type OrderResponse,
} from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { friendlyErrorMessage, isBusyError } from "@/lib/api/errors";
import { useHistoryStore } from "@/lib/stores/history-store";
import { useSessionStore } from "@/lib/stores/session-store";

export type ExecutionMode = "simulate" | "place";

export interface ExecutionEvidence {
  mode: ExecutionMode;
  request: OrderRequest;
  response: OrderResponse;
}

interface PendingOperation {
  id: string;
  request: OrderRequest;
}

function refusalLabel(response: OrderResponse): string {
  return response.refusal?.rule ?? response.refusal?.name ?? "risk refusal";
}

export function useExecution() {
  const queryClient = useQueryClient();
  const sessionId = useSessionStore((state) => state.sessionId);
  const sessionLabel = useSessionStore((state) => state.label);
  const preset = useSessionStore((state) => state.preset);
  const symbol = useSessionStore((state) => state.session?.market.symbol);
  const quoteDecimals = useSessionStore(
    (state) => state.session?.market.quoteDecimals ?? 0,
  );
  const touch = useSessionStore((state) => state.touch);
  const addRecord = useHistoryStore((state) => state.addRecord);

  const [simulation, setSimulation] = useState<ExecutionEvidence | null>(null);
  const [execution, setExecution] = useState<ExecutionEvidence | null>(null);
  const [lastError, setLastError] = useState<ApiError | null>(null);
  // One stable operation id per intended order. The id stays here while the
  // outcome is unknown so reconciliation reuses it instead of committing a
  // second order. A new id is only minted for a new user-initiated order.
  const [pendingOperation, setPendingOperation] = useState<PendingOperation | null>(null);
  const [outcomeUnknown, setOutcomeUnknown] = useState(false);

  const record = (evidence: ExecutionEvidence) => {
    if (!sessionLabel || !preset) return;
    addRecord({
      response: evidence.response,
      request: evidence.request,
      mode: evidence.mode,
      sessionLabel,
      preset,
      symbol: symbol ?? "—",
      quoteDecimals,
    });
  };

  const simulate = useMutation({
    mutationFn: (request: OrderRequest) => {
      if (!sessionId) throw new ApiError("no_session", "No active sandbox session.");
      return simulateOrder(sessionId, request);
    },
    onSuccess: (response, request) => {
      setLastError(null);
      setSimulation({ mode: "simulate", request, response });
      setExecution(null);
      record({ mode: "simulate", request, response });
      touch();
      if (response.accepted) {
        toast.info("Simulation accepted — no state committed.", {
          description: "The POST margin and position are previews.",
        });
      } else {
        toast.warning(`Simulation rejected — ${refusalLabel(response)}`, {
          description: "The read-only run did not change session state.",
        });
      }
    },
    onError: (error, request) => {
      const normalized =
        error instanceof ApiError
          ? error
          : new ApiError("unknown", "Simulation request failed.");
      setLastError(normalized);
      toast.error("Simulation request failed", {
        description: friendlyErrorMessage(normalized),
        ...(isBusyError(normalized)
          ? { action: { label: "Retry", onClick: () => simulate.mutate(request) } }
          : {}),
      });
    },
  });

  const place = useMutation({
    mutationFn: ({ id, request }: PendingOperation) => {
      if (!sessionId) throw new ApiError("no_session", "No active sandbox session.");
      return placeOrder(sessionId, request, id);
    },
    onSuccess: (response, { request }) => {
      setLastError(null);
      setOutcomeUnknown(false);
      setPendingOperation(null);
      setExecution({ mode: "place", request, response });
      record({ mode: "place", request, response });
      touch();
      if (sessionId) {
        void Promise.all([
          queryClient.invalidateQueries({ queryKey: queryKeys.limits(sessionId) }),
          queryClient.invalidateQueries({ queryKey: queryKeys.margin(sessionId) }),
          queryClient.invalidateQueries({
            queryKey: ["sandbox", "position", sessionId],
          }),
        ]);
      }
      if (response.accepted) {
        toast.success("Order committed", {
          description: `${response.order.side === "bid" ? "Buy" : "Sell"} ${
            response.order.numBaseLots
          } lots executed in the local LiteSVM.`,
        });
      } else {
        toast.error(`Order rejected — ${refusalLabel(response)}`, {
          description: "Inspect the atomic rollback evidence below.",
        });
      }
    },
    onError: (error, operation) => {
      const normalized =
        error instanceof ApiError
          ? error
          : new ApiError("unknown", "Execution request failed.");
      setLastError(normalized);
      if (isAmbiguousExecutionError(normalized)) {
        // The order may have committed. Keep the operation id and reconcile
        // with it; never silently mint a new id for a retry.
        setOutcomeUnknown(true);
        setPendingOperation(operation);
        toast.warning("Outcome unknown — reconciling", {
          description:
            "The sandbox did not confirm the execution. Reconcile with the original operation id before submitting another order.",
        });
      } else {
        setOutcomeUnknown(false);
        setPendingOperation(null);
        toast.error("Execution request failed", {
          description: friendlyErrorMessage(normalized),
          ...(isBusyError(normalized)
            ? { action: { label: "Retry", onClick: () => place.mutate(operation) } }
            : {}),
        });
      }
    },
  });

  /** Start one new intended order with a fresh, stable operation id. */
  const execute = (request: OrderRequest) => {
    if (pendingOperation) {
      toast.warning("Reconcile the previous execution first", {
        description:
          "The previous order may have committed. Reconcile it with the same operation id; a new order would not be safe yet.",
      });
      return;
    }
    const operation: PendingOperation = { id: newOperationId(), request };
    setPendingOperation(operation);
    setOutcomeUnknown(false);
    place.mutate(operation);
  };

  /** Retry/reconcile the ambiguous execution with its original operation id. */
  const reconcile = () => {
    if (!pendingOperation) return;
    place.mutate(pendingOperation);
  };

  const isPlaceRejected = execution?.mode === "place" && !execution.response.accepted;

  return {
    simulation,
    execution,
    lastError,
    simulate,
    place,
    execute,
    reconcile,
    outcomeUnknown,
    pendingOperationId: pendingOperation?.id ?? null,
    isBusy: simulate.isPending || place.isPending,
    isPlaceRejected,
    clearSimulation: () => setSimulation(null),
    clearExecution: () => {
      setExecution(null);
      setPendingOperation(null);
      setOutcomeUnknown(false);
    },
    clearError: () => setLastError(null),
  };
}
