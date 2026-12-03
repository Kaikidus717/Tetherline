import { create } from "zustand";

import type { Margin } from "@/lib/api";

export interface MarginObservation {
  timestamp: number;
  collateral: number;
  free: number;
  maintenance: number;
  initial: number;
}

interface ObservationState {
  sessionKey: string | null;
  observations: MarginObservation[];
  record: (sessionKey: string, margin: Margin, decimals: number) => void;
  reset: () => void;
}

const scale = (value: string, decimals: number) =>
  Number(BigInt(value)) / 10 ** decimals;

/**
 * Session-local observations from successive real /margin reads. This is not
 * account history and must always be labeled as browser-session observations.
 */
export const useObservationStore = create<ObservationState>((set) => ({
  sessionKey: null,
  observations: [],
  record: (sessionKey, margin, decimals) =>
    set((state) => {
      const sameSession = state.sessionKey === sessionKey;
      const previous = sameSession ? state.observations : [];
      const observation: MarginObservation = {
        timestamp: Date.now(),
        collateral: scale(margin.collateralQuoteLots, decimals),
        free: scale(margin.freeCollateralQuoteLots, decimals),
        maintenance: scale(margin.maintenanceMarginQuoteLots, decimals),
        initial: scale(margin.initialMarginQuoteLots, decimals),
      };
      const observations = [...previous, observation].slice(-120);
      return { sessionKey, observations };
    }),
  reset: () => set({ sessionKey: null, observations: [] }),
}));
