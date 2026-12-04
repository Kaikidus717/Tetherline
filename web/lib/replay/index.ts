import type { Health, OrderResponse } from "@/lib/api";

import raw from "./snapshot.json";

export const REPLAY_LABEL = "Recorded replay: real LiteSVM run, not live";

export interface ReplayScenario {
  side: "bid" | "ask";
  numBaseLots: number;
  priceInTicks: string;
  expected: "pass" | "refuse";
  actual: "pass" | "refuse";
  accepted: boolean;
  refusal: OrderResponse["refusal"];
  fill: OrderResponse["fill"];
  outcome: OrderResponse["execution"]["outcome"];
}

export interface ReplaySnapshot {
  commit: string;
  capturedAt: string;
  source: string;
  note: string;
  health: Health;
  normalSession: {
    session: { sessionId: string; [key: string]: unknown };
    [key: string]: unknown;
  };
  scenarios: ReplayScenario[];
  compliant: OrderResponse;
  breach: OrderResponse;
  breachSession: {
    session: { sessionId: string; [key: string]: unknown };
    [key: string]: unknown;
  };
}

export const replaySnapshot = raw as unknown as ReplaySnapshot;
export const REPLAY_COMMIT = replaySnapshot.commit;

export function replayCounts() {
  const pass = replaySnapshot.scenarios.filter((scenario) => scenario.actual === "pass").length;
  const refused = replaySnapshot.scenarios.length - pass;
  const mismatches = replaySnapshot.scenarios.filter(
    (scenario) => scenario.expected !== scenario.actual,
  ).length;
  return { pass, refused, mismatches };
}
