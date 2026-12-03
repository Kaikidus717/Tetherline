"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import {
  ApiError,
  placeOrder,
  simulateOrder,
  type OrderRequest,
  type OrderResponse,
} from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { useHistoryStore } from "@/lib/stores/history-store";
import { useSessionStore } from "@/lib/stores/session-store";

export type ExecutionMode = "simulate" | "place";

export interface ExecutionEvidence {
  mode: ExecutionMode;
  request: OrderRequest;
  response: OrderResponse;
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
    onError: (error) => {
      const normalized =
        error instanceof ApiError
          ? error
          : new ApiError("unknown", "Simulation request failed.");
      setLastError(normalized);
      toast.error("Simulation request failed", { description: normalized.message });
    },
  });

  const place = useMutation({
    mutationFn: (request: OrderRequest) => {
      if (!sessionId) throw new ApiError("no_session", "No active sandbox session.");
      return placeOrder(sessionId, request);
    },
    onSuccess: (response, request) => {
      setLastError(null);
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
    onError: (error) => {
      const normalized =
        error instanceof ApiError
          ? error
          : new ApiError("unknown", "Execution request failed.");
      setLastError(normalized);
      toast.error("Execution request failed", { description: normalized.message });
    },
  });

  const isPlaceRejected = execution?.mode === "place" && !execution.response.accepted;

  return {
    simulation,
    execution,
    lastError,
    simulate,
    place,
    isBusy: simulate.isPending || place.isPending,
    isPlaceRejected,
    clearSimulation: () => setSimulation(null),
    clearExecution: () => setExecution(null),
    clearError: () => setLastError(null),
  };
}
