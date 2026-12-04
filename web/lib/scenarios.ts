import { replaySnapshot, type ReplayScenario } from "@/lib/replay";

export interface ScenarioDefinition {
  id: string;
  side: "bid" | "ask";
  numBaseLots: number;
  priceInTicks: string;
  expected: "pass" | "refuse";
}

/**
 * The 20-scenario fixture. Expected outcomes come from the committed real
 * LiteSVM snapshot captured on 2026-12-04 (top-of-book passes; mandate refusals
 * use SIZE / MAX_BUY_PRICE / MIN_SELL_PRICE). Live runs compare against these
 * same expected values; any mismatch is surfaced, never hidden.
 */
export const SCENARIOS: ScenarioDefinition[] = replaySnapshot.scenarios.map(
  (scenario: ReplayScenario, index: number) => ({
    id: `scenario-${index + 1}`,
    side: scenario.side,
    numBaseLots: scenario.numBaseLots,
    priceInTicks: scenario.priceInTicks,
    expected: scenario.expected,
  }),
);

export const EXPECTED_PASS = SCENARIOS.filter((scenario) => scenario.expected === "pass").length;
export const EXPECTED_REFUSE = SCENARIOS.length - EXPECTED_PASS;
