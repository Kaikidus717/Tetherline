"use client";

import { useQuery } from "@tanstack/react-query";

import { getHealth, getLimits, getMargin, getPosition } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { useSessionStore } from "@/lib/stores/session-store";

export function useHealthQuery() {
  return useQuery({
    queryKey: queryKeys.health,
    queryFn: getHealth,
    staleTime: 5_000,
    // Three bounded retries with exponential backoff + jitter (Step 1). The
    // status component shows elapsed warming time while these run.
    retry: 3,
    retryDelay: (attempt) =>
      Math.min(1_000 * 2 ** attempt + Math.random() * 500, 8_000),
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
  });
}

export function useSandboxQueries() {
  const sessionId = useSessionStore((state) => state.sessionId);
  const session = useSessionStore((state) => state.session);
  const assetId = session?.market.assetId;

  const limits = useQuery({
    queryKey: sessionId
      ? queryKeys.limits(sessionId)
      : (["sandbox", "limits", "none"] as const),
    queryFn: () => getLimits(sessionId as string),
    enabled: Boolean(sessionId),
    staleTime: 2_000,
    retry: 0,
    refetchInterval: 10_000,
    refetchIntervalInBackground: false,
  });

  const margin = useQuery({
    queryKey: sessionId
      ? queryKeys.margin(sessionId)
      : (["sandbox", "margin", "none"] as const),
    queryFn: () => getMargin(sessionId as string),
    enabled: Boolean(sessionId),
    staleTime: 2_000,
    retry: 0,
    refetchInterval: 10_000,
    refetchIntervalInBackground: false,
  });

  const position = useQuery({
    queryKey: sessionId
      ? queryKeys.position(sessionId, assetId)
      : (["sandbox", "position", "none"] as const),
    queryFn: () => getPosition(sessionId as string, assetId),
    enabled: Boolean(sessionId),
    staleTime: 2_000,
    retry: 0,
    refetchInterval: 10_000,
    refetchIntervalInBackground: false,
  });

  return { limits, margin, position };
}
