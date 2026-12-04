import { create } from "zustand";

import type {
  Preset,
  ResetResponse,
  SessionInfo,
  SessionResponse,
} from "@/lib/api";

let sessionSequence = 0;

export interface SessionState {
  sessionId: string | null;
  session: SessionInfo | null;
  preset: Preset | null;
  label: string | null;
  startedAt: number | null;
  lastTouch: number | null;
  /** Last browser-initiated action; used to distinguish external MCP activity. */
  lastLocalActionAt: number | null;
  setFromSessionResponse: (response: SessionResponse) => void;
  setFromReset: (response: ResetResponse) => void;
  clearSession: () => void;
  touch: () => void;
}

/**
 * In-memory only. The session ID is a bearer capability: never persist it,
 * put it in a URL, or write it to a log.
 */
export const useSessionStore = create<SessionState>((set) => ({
  sessionId: null,
  session: null,
  preset: null,
  label: null,
  startedAt: null,
  lastTouch: null,
  lastLocalActionAt: null,
  setFromSessionResponse: (response) => {
    sessionSequence += 1;
    set({
      sessionId: response.session.sessionId,
      session: response.session,
      preset: response.session.preset,
      label: `S${sessionSequence}`,
      startedAt: Date.now(),
      lastTouch: Date.now(),
    });
  },
  setFromReset: (response) => {
    set({
      session: response.session,
      preset: response.session.preset,
      startedAt: Date.now(),
      lastTouch: Date.now(),
    });
  },
  clearSession: () => {
    set({
      sessionId: null,
      session: null,
      preset: null,
      label: null,
      startedAt: null,
      lastTouch: null,
      lastLocalActionAt: null,
    });
  },
  touch: () => set({ lastTouch: Date.now(), lastLocalActionAt: Date.now() }),
}));
