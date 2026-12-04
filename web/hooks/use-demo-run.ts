"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef, useState } from "react";

import {
  ApiError,
  closeSession,
  createSession,
  placeOrder,
  simulateOrder,
  type OrderRequest,
  type OrderResponse,
} from "@/lib/api";
import { friendlyErrorMessage } from "@/lib/api/errors";
import { queryKeys } from "@/lib/query-keys";
import { useHistoryStore } from "@/lib/stores/history-store";
import { useSessionStore } from "@/lib/stores/session-store";

export type DemoStepStatus = "pending" | "active" | "done" | "error";

export interface DemoStep {
  key: string;
  label: string;
  status: DemoStepStatus;
}

export interface DemoResult {
  committed: OrderResponse | null;
  rejected: OrderResponse | null;
}

const INITIAL_STEPS: DemoStep[] = [
  { key: "start", label: "Start a Normal session", status: "pending" },
  { key: "simulate", label: "Simulate a passing order", status: "pending" },
  { key: "commit", label: "Commit the order", status: "pending" },
  { key: "switch", label: "Switch to Risk breach", status: "pending" },
  { key: "breach-simulate", label: "Simulate the breaching order", status: "pending" },
  { key: "breach-execute", label: "Execute and verify rollback", status: "pending" },
];

function initialSteps(): DemoStep[] {
  return INITIAL_STEPS.map((step) => ({ ...step }));
}

/**
 * Runs the judge demo with real API calls only: a Normal session with a
 * committed order, then a Risk-breach session whose order reverts after the
 * Phoenix CPI. Every step is marked as it completes; no result is fabricated.
 */
export function useDemoRun() {
  const queryClient = useQueryClient();
  const setFromSessionResponse = useSessionStore((state) => state.setFromSessionResponse);
  const clearSession = useSessionStore((state) => state.clearSession);
  const addRecord = useHistoryStore((state) => state.addRecord);
  const [steps, setSteps] = useState<DemoStep[]>(initialSteps);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<DemoResult>({ committed: null, rejected: null });
  const [error, setError] = useState<string | null>(null);
  const runningRef = useRef(false);

  const setStep = useCallback((key: string, status: DemoStepStatus) => {
    setSteps((current) =>
      current.map((step) => (step.key === key ? { ...step, status } : step)),
    );
  }, []);

  const seed = useCallback(
    (response: Awaited<ReturnType<typeof createSession>>) => {
      const id = response.session.sessionId;
      queryClient.setQueryData(queryKeys.limits(id), response.limits);
      queryClient.setQueryData(queryKeys.margin(id), response.margin);
      queryClient.setQueryData(
        queryKeys.position(id, response.session.market.assetId),
        response.position,
      );
    },
    [queryClient],
  );

  const record = useCallback(
    (
      response: OrderResponse,
      request: OrderRequest,
      mode: "simulate" | "place",
      symbol: string,
      quoteDecimals: number,
    ) => {
      const state = useSessionStore.getState();
      addRecord({
        response,
        request,
        mode,
        sessionLabel: state.label ?? "demo",
        preset: state.preset ?? "default",
        symbol,
        quoteDecimals,
      });
    },
    [addRecord],
  );

  const run = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    setRunning(true);
    setError(null);
    setResult({ committed: null, rejected: null });
    setSteps(initialSteps());

    let activeSession: string | null = null;
    try {
      const existing = useSessionStore.getState().sessionId;
      if (existing) {
        try {
          await closeSession(existing);
        } catch (closeError) {
          if (!(closeError instanceof ApiError)) throw closeError;
        }
        clearSession();
      }

      setStep("start", "active");
      const normal = await createSession("default");
      activeSession = normal.session.sessionId;
      setFromSessionResponse(normal);
      seed(normal);
      const market = normal.session.market;
      setStep("start", "done");

      const compliantRequest: OrderRequest = {
        side: "bid",
        numBaseLots: 5,
        priceInTicks: market.defaultBidPriceTicks,
        matchLimit: 10,
        minBaseLotsToFill: 1,
      };

      setStep("simulate", "active");
      const simulation = await simulateOrder(activeSession, compliantRequest);
      record(simulation, compliantRequest, "simulate", market.symbol, market.quoteDecimals);
      setStep("simulate", "done");

      setStep("commit", "active");
      const committed = await placeOrder(
        activeSession,
        compliantRequest,
        `demo-${Date.now()}-compliant`,
      );
      record(committed, compliantRequest, "place", market.symbol, market.quoteDecimals);
      setResult((current) => ({ ...current, committed }));
      setStep("commit", "done");

      setStep("switch", "active");
      await closeSession(activeSession);
      activeSession = null;
      clearSession();
      const breach = await createSession("risk_breach");
      activeSession = breach.session.sessionId;
      setFromSessionResponse(breach);
      seed(breach);
      const breachMarket = breach.session.market;
      setStep("switch", "done");

      const breachRequest: OrderRequest = {
        side: "bid",
        numBaseLots: 1,
        priceInTicks: breachMarket.defaultBidPriceTicks,
        matchLimit: 10,
        minBaseLotsToFill: 1,
      };

      setStep("breach-simulate", "active");
      const breachSimulation = await simulateOrder(activeSession, breachRequest);
      record(
        breachSimulation,
        breachRequest,
        "simulate",
        breachMarket.symbol,
        breachMarket.quoteDecimals,
      );
      setStep("breach-simulate", "done");

      setStep("breach-execute", "active");
      const rejected = await placeOrder(
        activeSession,
        breachRequest,
        `demo-${Date.now()}-breach`,
      );
      record(rejected, breachRequest, "place", breachMarket.symbol, breachMarket.quoteDecimals);
      setResult((current) => ({ ...current, rejected }));
      setStep("breach-execute", "done");

      if (activeSession) {
        void Promise.all([
          queryClient.invalidateQueries({ queryKey: queryKeys.limits(activeSession) }),
          queryClient.invalidateQueries({ queryKey: queryKeys.margin(activeSession) }),
          queryClient.invalidateQueries({
            queryKey: ["sandbox", "position", activeSession],
          }),
          queryClient.invalidateQueries({ queryKey: queryKeys.health }),
        ]);
      }
    } catch (caught) {
      const message = friendlyErrorMessage(caught);
      setError(message);
      setSteps((current) =>
        current.map((step) =>
          step.status === "active" ? { ...step, status: "error" } : step,
        ),
      );
    } finally {
      runningRef.current = false;
      setRunning(false);
    }
  }, [clearSession, queryClient, record, seed, setFromSessionResponse, setStep]);

  return { run, running, steps, result, error };
}

