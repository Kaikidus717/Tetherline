"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";

import { ApiError } from "@/lib/api";
import { useSessionStore } from "@/lib/stores/session-store";

import { useSandboxQueries } from "./use-sandbox-queries";

const SESSION_ERROR_CODES = new Set(["session_not_found", "session_expired"]);

/**
 * Clears the in-memory session if any state query reports that the sandbox no
 * longer knows it. Timeouts and transport failures do not clear the session.
 */
export function SessionGuard() {
  const clearSession = useSessionStore((state) => state.clearSession);
  const sessionId = useSessionStore((state) => state.sessionId);
  const { limits, margin, position } = useSandboxQueries();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    const errors = [limits.error, margin.error, position.error];
    const sessionError = errors.find(
      (error): error is ApiError =>
        error instanceof ApiError && SESSION_ERROR_CODES.has(error.code),
    );
    if (!sessionError || !sessionId) return;
    const marker = `${sessionId}:${sessionError.code}`;
    if (handled.current === marker) return;
    handled.current = marker;
    clearSession();
    toast.error("Sandbox session expired", {
      description: "Start a new local session to continue.",
    });
  }, [clearSession, limits.error, margin.error, position.error, sessionId]);

  return null;
}
