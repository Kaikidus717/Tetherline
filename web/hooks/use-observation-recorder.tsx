"use client";

import { useEffect } from "react";

import { useSandboxQueries } from "./use-sandbox-queries";
import { useSessionStore } from "@/lib/stores/session-store";
import { useObservationStore } from "@/lib/stores/observation-store";

/** Records genuine margin reads for the session trajectory chart. */
export function ObservationRecorder() {
  const session = useSessionStore((state) => state.session);
  const label = useSessionStore((state) => state.label);
  const startedAt = useSessionStore((state) => state.startedAt);
  const { margin } = useSandboxQueries();
  const record = useObservationStore((state) => state.record);
  const reset = useObservationStore((state) => state.reset);

  useEffect(() => {
    if (!session || !label || !startedAt) {
      reset();
      return;
    }
    if (margin.data) {
      record(
        `${label}:${startedAt}`,
        margin.data.margin,
        session.market.quoteDecimals,
      );
    }
  }, [label, margin.data, margin.dataUpdatedAt, record, reset, session, startedAt]);

  return null;
}
