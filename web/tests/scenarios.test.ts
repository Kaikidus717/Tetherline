import { describe, expect, it } from "vitest";

import type { OrderResponse } from "@/lib/api";
import { enforcementHighlight } from "@/lib/enforcement";
import { replaySnapshot } from "@/lib/replay";
import { EXPECTED_PASS, EXPECTED_REFUSE, SCENARIOS } from "@/lib/scenarios";

function response(overrides: Record<string, unknown>): OrderResponse {
  return {
    accepted: true,
    execution: { committed: true, outcome: "executed" },
    refusal: null,
    ...overrides,
  } as unknown as OrderResponse;
}

describe("enforcement mapping", () => {
  it("highlights a committed result at the commit stage", () => {
    expect(enforcementHighlight(response({}))).toEqual({
      stage: 4,
      tone: "success",
      label: "Committed",
    });
  });

  it("maps mandate refusals to stage 1 and margin refusals to stage 3", () => {
    const size = enforcementHighlight(
      response({
        accepted: false,
        execution: { committed: false, outcome: "rejected" },
        refusal: { rule: "SIZE" },
      }),
    );
    expect(size).toEqual({ stage: 1, tone: "danger", label: "SIZE" });

    const margin = enforcementHighlight(
      response({
        accepted: false,
        execution: { committed: false, outcome: "rejected" },
        refusal: { rule: "MAINTENANCE_CAP" },
      }),
    );
    expect(margin).toEqual({ stage: 3, tone: "danger", label: "MAINTENANCE_CAP" });
  });

  it("maps an undecoded venue refusal to the Phoenix stage", () => {
    const venue = enforcementHighlight(
      response({
        accepted: false,
        execution: { committed: false, outcome: "rejected" },
        refusal: { rule: null, name: "TetherlineRefused" },
      }),
    );
    expect(venue).toEqual({ stage: 2, tone: "danger", label: "TetherlineRefused" });
    expect(enforcementHighlight(null)).toBeNull();
  });
});

describe("20-scenario fixture", () => {
  it("has ten passing and ten refused expectations", () => {
    expect(SCENARIOS).toHaveLength(20);
    expect(EXPECTED_PASS).toBe(10);
    expect(EXPECTED_REFUSE).toBe(10);
  });

  it("matches the committed real snapshot exactly", () => {
    expect(replaySnapshot.scenarios).toHaveLength(20);
    const mismatches = replaySnapshot.scenarios.filter(
      (scenario) => scenario.expected !== scenario.actual,
    );
    expect(mismatches).toEqual([]);
    expect(replaySnapshot.scenarios.filter((scenario) => scenario.actual === "pass")).toHaveLength(
      10,
    );
  });

  it("contains a committed order and a post-CPI maintenance-cap rollback", () => {
    expect(replaySnapshot.compliant.accepted).toBe(true);
    expect(replaySnapshot.compliant.execution.committed).toBe(true);
    expect(replaySnapshot.breach.accepted).toBe(false);
    expect(replaySnapshot.breach.refusal?.rule).toBe("MAINTENANCE_CAP");
    expect(replaySnapshot.breach.state.traderBytesUnchanged).toBe(true);
    expect(
      replaySnapshot.breach.logs.some((line) =>
        line.includes("Successfully added position to selected trader"),
      ),
    ).toBe(true);
  });
});
