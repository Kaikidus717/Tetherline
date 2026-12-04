import { create } from "zustand";

import type { Margin } from "@/lib/api";

export interface MarginObservation {
  timestamp: number;
  collateral: string;
  free: string;
  maintenance: string;
  initial: string;
}

interface ObservationState {
  sessionKey: string | null;
  observations: MarginObservation[];
  record: (sessionKey: string, margin: Margin) => void;
  reset: () => void;
}

/**
 * Session-local observations from successive real /margin reads. Raw decimal
 * strings are retained so display and comparisons never lose precision.
 */
export const useObservationStore = create<ObservationState>((set) => ({
  sessionKey: null,
  observations: [],
  record: (sessionKey, margin) =>
    set((state) => {
      const sameSession = state.sessionKey === sessionKey;
      const previous = sameSession ? state.observations : [];
      const observation: MarginObservation = {
        timestamp: Date.now(),
        collateral: margin.collateralQuoteLots,
        free: margin.freeCollateralQuoteLots,
        maintenance: margin.maintenanceMarginQuoteLots,
        initial: margin.initialMarginQuoteLots,
      };
      const observations = [...previous, observation].slice(-120);
      return { sessionKey, observations };
    }),
  reset: () => set({ sessionKey: null, observations: [] }),
}));

