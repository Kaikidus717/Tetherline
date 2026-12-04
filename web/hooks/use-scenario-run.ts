"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef, useState } from "react";

import type { ScenarioResultRow } from "@/components/execution/scenario-results";
import {
  ApiError,
  closeSession,
  createSession,
  simulateOrder,
} from "@/lib/api";
import { friendlyErrorMessage } from "@/lib/api/errors";
import { queryKeys } from "@/lib/query-keys";
import { EXPECTED_PASS, EXPECTED_REFUSE, SCENARIOS } from "@/lib/scenarios";
import { useSessionStore } from "@/lib/stores/session-store";

/**
 * Runs the 20 fixture scenarios as real /simulate calls on a fresh Normal
 * session. Nothing is committed, and expected outcomes are compared against
 * the committed snapshot; mismatches are surfaced by the results board.
 */
export function useScenarioRun() {
  const queryClient = useQueryClient();
  const setFromSessionResponse = useSessionStore((state) => state.setFromSessionResponse);
  const clearSession = useSessionStore((state) => state.clearSession);
  const [rows, setRows] = useState<ScenarioResultRow[]>([]);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const runningRef = useRef(false);

  const runAll = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    setRunning(true);
    setError(null);
    setRows([]);
    setProgress(0);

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

      const created = await createSession("default");
      const sessionId = created.session.sessionId;
      setFromSessionResponse(created);
      queryClient.setQueryData(queryKeys.limits(sessionId), created.limits);
      queryClient.setQueryData(queryKeys.margin(sessionId), created.margin);
      queryClient.setQueryData(
        queryKeys.position(sessionId, created.session.market.assetId),
        created.position,
      );

      const collected: ScenarioResultRow[] = [];
      for (let index = 0; index < SCENARIOS.length; index += 1) {
        const scenario = SCENARIOS[index];
        const response = await simulateOrder(sessionId, {
          side: scenario.side,
          numBaseLots: scenario.numBaseLots,
          priceInTicks: scenario.priceInTicks,
          matchLimit: 10,
          minBaseLotsToFill: 1,
        });
        const actual = response.accepted ? "pass" : "refuse";
        collected.push({
          id: scenario.id,
          side: scenario.side,
          numBaseLots: scenario.numBaseLots,
          priceInTicks: scenario.priceInTicks,
          expected: scenario.expected,
          actual,
          rule: response.refusal?.rule ?? null,
        });
        setRows([...collected]);
        setProgress(index + 1);
      }

      void queryClient.invalidateQueries({ queryKey: queryKeys.health });
    } catch (caught) {
      setError(friendlyErrorMessage(caught));
    } finally {
      runningRef.current = false;
      setRunning(false);
    }
  }, [clearSession, queryClient, setFromSessionResponse]);

  return {
    runAll,
    running,
    rows,
    progress,
    error,
    expectedPass: EXPECTED_PASS,
    expectedRefuse: EXPECTED_REFUSE,
  };
}
