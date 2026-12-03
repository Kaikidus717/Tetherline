import type { LimitsResponse, MarginResponse, PositionResponse } from "@/lib/api";
import { isU64Max, ratioPercent, toBigInt } from "@/lib/format";
import { cn } from "@/lib/utils";

export type ConstraintState = "healthy" | "near" | "breached" | "none";

export interface ConstraintStateRow {
  label: string;
  state: ConstraintState;
}

function ceilingState(percent: number | null): ConstraintState {
  if (percent === null) return "none";
  if (percent >= 100) return "breached";
  if (percent >= 80) return "near";
  return "healthy";
}

export function buildConstraintStates(
  limits: LimitsResponse,
  margin: MarginResponse | undefined,
  position: PositionResponse | undefined,
): ConstraintStateRow[] {
  const mandate = limits.mandate;
  const rawExposure = position?.position ? toBigInt(position.position.baseLots) : 0n;
  const exposure = rawExposure < 0n ? -rawExposure : rawExposure;
  const states: ConstraintStateRow[] = [
    {
      label: "Order capacity",
      state: ceilingState(ratioPercent(mandate.ordersUsed, mandate.maxOrdersTotal)),
    },
    {
      label: "Net exposure",
      state: ceilingState(
        isU64Max(mandate.maxNetExposureBaseLots)
          ? null
          : ratioPercent(exposure, mandate.maxNetExposureBaseLots),
      ),
    },
    {
      label: "Maintenance ceiling",
      state: ceilingState(
        isU64Max(mandate.maxMaintenanceMarginQuoteLots) || !margin
          ? null
          : ratioPercent(
              margin.margin.maintenanceMarginQuoteLots,
              mandate.maxMaintenanceMarginQuoteLots,
            ),
      ),
    },
    {
      label: "Mandate life",
      state: ceilingState(ratioPercent(limits.currentSlot, mandate.expiresAtSlot)),
    },
  ];

  if (mandate.minFreeCollateralQuoteLots !== "0" && margin) {
    states.push({
      label: "Free collateral floor",
      state:
        toBigInt(margin.margin.freeCollateralQuoteLots) >=
        toBigInt(mandate.minFreeCollateralQuoteLots)
          ? "healthy"
          : "breached",
    });
  }
  if (mandate.minCollateralQuoteLots !== "0" && margin) {
    states.push({
      label: "Collateral floor",
      state:
        toBigInt(margin.margin.collateralQuoteLots) >=
        toBigInt(mandate.minCollateralQuoteLots)
          ? "healthy"
          : "breached",
    });
  }
  return states;
}

const tone: Record<ConstraintState, { text: string; bar: string; label: string }> = {
  healthy: { text: "text-accent", bar: "bg-accent", label: "Healthy" },
  near: { text: "text-warning", bar: "bg-warning", label: "Near limit" },
  breached: { text: "text-danger", bar: "bg-danger", label: "Breached" },
  none: { text: "text-muted", bar: "bg-faint", label: "No ceiling" },
};

export function ConstraintSummary({ states }: { states: ConstraintStateRow[] }) {
  const counts = states.reduce(
    (acc, row) => {
      acc[row.state] += 1;
      return acc;
    },
    { healthy: 0, near: 0, breached: 0, none: 0 } satisfies Record<ConstraintState, number>,
  );
  const total = states.length;

  return (
    <div className="border-b border-line px-4 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[11px] font-medium text-ink">Constraint state</h3>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10px]">
          {(["healthy", "near", "breached", "none"] as const).map((state) => (
            <span key={state} className={cn("inline-flex items-center gap-1.5", tone[state].text)}>
              <span className={cn("h-1.5 w-1.5", tone[state].bar)} aria-hidden="true" />
              {tone[state].label} {counts[state]}
            </span>
          ))}
        </div>
      </div>
      <div className="mt-2 flex h-1.5 overflow-hidden border border-line bg-raised" aria-hidden="true">
        {(["healthy", "near", "breached", "none"] as const).map((state) =>
          counts[state] > 0 ? (
            <div
              key={state}
              className={cn("h-full", tone[state].bar)}
              style={{ width: `${(counts[state] / total) * 100}%` }}
            />
          ) : null,
        )}
      </div>
      <p className="mt-1.5 text-[10px] leading-4 text-faint">
        Derived only from constraints present in the active mandate. A ceiling with no configured
        limit is counted as “No ceiling”, not as healthy.
      </p>
    </div>
  );
}
