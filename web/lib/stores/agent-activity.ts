import { create } from "zustand";

interface AgentActivityState {
  /** Timestamp of the last ordersUsed increase not caused by this browser. */
  lastExternalActionAt: number | null;
  /** ordersUsed value observed at detection, for an honest delta display. */
  ordersUsed: string | null;
  markExternal: (ordersUsed: string) => void;
  reset: () => void;
}

/**
 * Evidence-based MCP visibility. The sandbox API does not report which client
 * placed an order, so this records only an external counter increase: it never
 * invents a side, size, price or signature for that order.
 */
export const useAgentActivityStore = create<AgentActivityState>((set) => ({
  lastExternalActionAt: null,
  ordersUsed: null,
  markExternal: (ordersUsed) => set({ lastExternalActionAt: Date.now(), ordersUsed }),
  reset: () => set({ lastExternalActionAt: null, ordersUsed: null }),
}));
