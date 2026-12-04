import { describe, expect, it } from "vitest";

import { buildConstraintStates } from "@/components/risk/constraint-summary";
import type { LimitsResponse, MarginResponse, PositionResponse } from "@/lib/api";
import { MAX_U64 } from "@/lib/format";

function limits(overrides: Partial<LimitsResponse["mandate"]> = {}): LimitsResponse {
  return {
    currentSlot: "200",
    expired: false,
    paused: false,
    remainingOrders: "100",
    mandate: {
      ordersUsed: "0",
      maxOrdersTotal: "100",
      maxNetExposureBaseLots: MAX_U64,
      maxMaintenanceMarginQuoteLots: "1000000",
      minFreeCollateralQuoteLots: "500",
      minCollateralQuoteLots: "1000",
      ...overrides,
    },
  } as unknown as LimitsResponse;
}

describe("constraint state derivation", () => {
  it("does not mark configured constraints healthy when the reading is missing", () => {
    const states = buildConstraintStates(limits(), undefined, undefined);
    const byKey = Object.fromEntries(states.map((row) => [row.key, row.state]));
    expect(byKey.orders).toBe("healthy");
    expect(byKey.exposure).toBe("unconfigured");
    expect(byKey.maintenance).toBe("unavailable");
    expect(byKey["free-floor"]).toBe("unavailable");
    expect(byKey["collateral-floor"]).toBe("unavailable");
    expect(states.some((row) => row.state === "healthy" && row.key !== "orders")).toBe(false);
  });

  it("distinguishes a confirmed flat position from an unavailable read", () => {
    const margin = {
      margin: {
        maintenanceMarginQuoteLots: "0",
        freeCollateralQuoteLots: "2000",
        collateralQuoteLots: "2000",
      },
    } as unknown as MarginResponse;
    const flat = {
      position: { baseLots: "0" },
    } as unknown as PositionResponse;
    const withExposureLimit = limits({ maxNetExposureBaseLots: "100" });
    const flatStates = buildConstraintStates(withExposureLimit, margin, flat);
    const unavailableStates = buildConstraintStates(withExposureLimit, margin, undefined);
    expect(flatStates.find((row) => row.key === "exposure")?.state).toBe("healthy");
    expect(unavailableStates.find((row) => row.key === "exposure")?.state).toBe("unavailable");
    expect(flatStates.find((row) => row.key === "maintenance")?.state).toBe("healthy");
    expect(flatStates.find((row) => row.key === "free-floor")?.state).toBe("healthy");
    expect(flatStates.find((row) => row.key === "collateral-floor")?.state).toBe("healthy");
  });

  it("marks configured floors breached only from an actual reading", () => {
    const margin = {
      margin: {
        maintenanceMarginQuoteLots: "0",
        freeCollateralQuoteLots: "100",
        collateralQuoteLots: "100",
      },
    } as unknown as MarginResponse;
    const states = buildConstraintStates(limits(), margin, undefined);
    expect(states.find((row) => row.key === "free-floor")?.state).toBe("breached");
    expect(states.find((row) => row.key === "collateral-floor")?.state).toBe("breached");
  });
});
