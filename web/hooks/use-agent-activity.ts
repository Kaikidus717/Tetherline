"use client";

import { useEffect, useRef } from "react";

import { useSandboxQueries } from "@/hooks/use-sandbox-queries";
import { useAgentActivityStore } from "@/lib/stores/agent-activity";
import { useSessionStore } from "@/lib/stores/session-store";

/**
 * Detects order-counter increases that did not come from this browser and
 * records them as external MCP activity. It does not guess order details.
 */
export function useAgentActivity() {
  const sessionId = useSessionStore((state) => state.sessionId);
  const lastLocalActionAt = useSessionStore((state) => state.lastLocalActionAt);
  const used = useSandboxQueries().limits.data?.mandate.ordersUsed ?? null;
  const markExternal = useAgentActivityStore((state) => state.markExternal);
  const reset = useAgentActivityStore((state) => state.reset);
  const previous = useRef<{ sessionId: string | null; used: string | null }>({
    sessionId: null,
    used: null,
  });

  useEffect(() => {
    if (previous.current.sessionId !== sessionId) {
      previous.current = { sessionId, used: null };
      reset();
    }
  }, [reset, sessionId]);

  useEffect(() => {
    if (!sessionId || used === null) return;
    const prev = previous.current;
    if (prev.sessionId === sessionId && prev.used !== null) {
      const before = Number(prev.used);
      const after = Number(used);
      if (after > before && Date.now() - (lastLocalActionAt ?? 0) > 3_000) {
        markExternal(used);
      }
    }
    previous.current = { sessionId, used };
  }, [lastLocalActionAt, markExternal, sessionId, used]);

  return useAgentActivityStore();
}
