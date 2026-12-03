import { create } from "zustand";

import type {
  ExecutionOutcome,
  OrderRequest,
  OrderResponse,
  Preset,
} from "@/lib/api";

export type ExecutionMode = "simulate" | "place";

/** Session IDs are deliberately removed before anything is retained. */
export type StoredOrderResponse = Omit<OrderResponse, "sessionId">;

export interface ExecutionRecord {
  id: string;
  timestamp: number;
  sessionLabel: string;
  preset: Preset;
  symbol: string;
  quoteDecimals: number;
  mode: ExecutionMode;
  request: OrderRequest;
  response: StoredOrderResponse;
  outcome: ExecutionOutcome;
}

interface AddRecordInput {
  response: OrderResponse;
  request: OrderRequest;
  mode: ExecutionMode;
  sessionLabel: string;
  preset: Preset;
  symbol: string;
  quoteDecimals: number;
}

interface HistoryState {
  records: ExecutionRecord[];
  addRecord: (input: AddRecordInput) => void;
  clearHistory: () => void;
}

let recordSequence = 0;

function sanitize(response: OrderResponse): StoredOrderResponse {
  const { sessionId: _sessionId, ...rest } = response;
  return rest;
}

/**
 * Session-local, in-memory execution history. It is lost on reload and is
 * never presented as server-persisted audit data.
 */
export const useHistoryStore = create<HistoryState>((set) => ({
  records: [],
  addRecord: ({ response, request, mode, sessionLabel, preset, symbol, quoteDecimals }) => {
    recordSequence += 1;
    const record: ExecutionRecord = {
      id: `exec-${Date.now()}-${recordSequence}`,
      timestamp: Date.now(),
      sessionLabel,
      preset,
      symbol,
      quoteDecimals,
      mode,
      request,
      response: sanitize(response),
      outcome: response.execution.outcome,
    };
    set((state) => ({
      records: [record, ...state.records].slice(0, 200),
    }));
  },
  clearHistory: () => set({ records: [] }),
}));
