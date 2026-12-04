"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import {
  ApiError,
  closeSession,
  createSession,
  pauseMandate,
  resetSession,
  resumeMandate,
  type Preset,
  type SessionResponse,
} from "@/lib/api";
import { friendlyErrorMessage, isBusyError } from "@/lib/api/errors";
import { queryKeys } from "@/lib/query-keys";
import { useSessionStore } from "@/lib/stores/session-store";

const presetLabel: Record<Preset, string> = {
  default: "normal execution",
  risk_breach: "risk breach",
};

function errorMessage(error: unknown): string {
  return friendlyErrorMessage(error);
}

export function useSessionActions() {
  const queryClient = useQueryClient();
  const sessionId = useSessionStore((state) => state.sessionId);
  const setFromSessionResponse = useSessionStore(
    (state) => state.setFromSessionResponse,
  );
  const setFromReset = useSessionStore((state) => state.setFromReset);
  const clearSession = useSessionStore((state) => state.clearSession);

  const seedQueries = (response: SessionResponse) => {
    const id = response.session.sessionId;
    queryClient.setQueryData(queryKeys.limits(id), response.limits);
    queryClient.setQueryData(queryKeys.margin(id), response.margin);
    queryClient.setQueryData(
      queryKeys.position(id, response.session.market.assetId),
      response.position,
    );
  };

  const create = useMutation({
    mutationFn: (preset: Preset) => createSession(preset),
    onSuccess: (response) => {
      setFromSessionResponse(response);
      seedQueries(response);
      queryClient.invalidateQueries({ queryKey: queryKeys.health });
      toast.success(`Sandbox session started — ${presetLabel[response.session.preset]}`);
    },
    onError: (error, preset) => {
      toast.error("Could not start sandbox session", {
        description: errorMessage(error),
        ...(isBusyError(error)
          ? { action: { label: "Retry", onClick: () => create.mutate(preset) } }
          : {}),
      });
    },
  });

  const restart = useMutation({
    mutationFn: async (preset: Preset) => {
      const current = useSessionStore.getState().sessionId;
      if (current) {
        try {
          await closeSession(current);
        } catch (error) {
          if (
            !(
              error instanceof ApiError &&
              (error.code === "session_not_found" ||
                error.code === "session_expired")
            )
          ) {
            throw error;
          }
        }
        queryClient.removeQueries({ queryKey: queryKeys.limits(current) });
        queryClient.removeQueries({ queryKey: queryKeys.margin(current) });
        queryClient.removeQueries({ queryKey: ["sandbox", "position", current] });
        clearSession();
      }
      return createSession(preset);
    },
    onSuccess: (response) => {
      setFromSessionResponse(response);
      seedQueries(response);
      queryClient.invalidateQueries({ queryKey: queryKeys.health });
      toast.success(`Sandbox session started — ${presetLabel[response.session.preset]}`);
    },
    onError: (error, preset) => {
      toast.error("Could not switch sandbox scenario", {
        description: errorMessage(error),
        ...(isBusyError(error)
          ? { action: { label: "Retry", onClick: () => restart.mutate(preset) } }
          : {}),
      });
    },
  });

  const close = useMutation({
    mutationFn: () => {
      if (!sessionId) throw new ApiError("no_session", "No active session.");
      return closeSession(sessionId);
    },
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ["sandbox"] });
      clearSession();
      toast.info("Sandbox session closed.");
    },
    onError: (error) => {
      toast.error("Could not close sandbox session", {
        description: errorMessage(error),
      });
    },
  });

  const reset = useMutation({
    mutationFn: () => {
      if (!sessionId) throw new ApiError("no_session", "No active session.");
      return resetSession(sessionId);
    },
    onSuccess: (response) => {
      setFromReset(response);
      seedQueries(response);
      queryClient.invalidateQueries({ queryKey: queryKeys.health });
      toast.success("Sandbox fixture reset", {
        description: "State is fresh, but place/simulate budgets are not restored.",
      });
    },
    onError: (error) => {
      toast.error("Sandbox reset failed", {
        description: errorMessage(error),
        ...(isBusyError(error)
          ? { action: { label: "Retry", onClick: () => reset.mutate() } }
          : {}),
      });
    },
  });

  const pause = useMutation({
    mutationFn: () => {
      if (!sessionId) throw new ApiError("no_session", "No active session.");
      return pauseMandate(sessionId);
    },
    onSuccess: () => {
      if (sessionId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.limits(sessionId) });
      }
      toast.success("Mandate paused");
    },
    onError: (error) => {
      toast.error("Could not pause mandate", { description: errorMessage(error) });
    },
  });

  const resume = useMutation({
    mutationFn: () => {
      if (!sessionId) throw new ApiError("no_session", "No active session.");
      return resumeMandate(sessionId);
    },
    onSuccess: () => {
      if (sessionId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.limits(sessionId) });
      }
      toast.success("Mandate resumed");
    },
    onError: (error) => {
      toast.error("Could not resume mandate", { description: errorMessage(error) });
    },
  });

  return {
    create,
    restart,
    close,
    reset,
    pause,
    resume,
    busy:
      create.isPending ||
      restart.isPending ||
      close.isPending ||
      reset.isPending ||
      pause.isPending ||
      resume.isPending,
  };
}
