import type { LimitsResponse, MarginResponse, PositionResponse } from "@/lib/api";
import { isU64Max, ratioPercent, toBigInt } from "@/lib/format";
import { cn } from "@/lib/utils";

export type ConstraintState = "healthy" | "near" | "breached" | "unconfigured" | "unavailable";

export interface ConstraintStateRow {
  key: string;
  label: string;
  state: ConstraintState;
}

function ceilingState(actual: string | null, limit: string): ConstraintState {
  if (isU64Max(limit)) return "unconfigured";
  if (actual === null) return "unavailable";
  const percent = ratioPercent(actual, limit);
  if (percent === null) return "unavailable";
  if (percent >= 100) return "breached";
  if (percent >= 80) return "near";
  return "healthy";
}

function floorState(actual: string | null, floor: string): ConstraintState {
  if (floor === "0") return "unconfigured";
  if (actual === null) return "unavailable";
  return toBigInt(actual) >= toBigInt(floor) ? "healthy" : "breached";
}

/**
 * Counts the five measurable constraints only. Per-order caps and permission
 * flags are rules, not utilization measurements, and are listed separately in
 * the constraint map.
 */
export function buildConstraintStates(
  limits: LimitsResponse,
  margin: MarginResponse | undefined,
  position: PositionResponse | undefined,
): ConstraintStateRow[] {
  const mandate = limits.mandate;
  const exposure =
    position?.position === undefined
      ? null
      : (() => {
          const raw = toBigInt(position.position.baseLots);
          return (raw < 0n ? -raw : raw).toString();
        })();

  return [
    {
      key: "orders",
      label: "Order capacity",
      state: ceilingState(mandate.ordersUsed, mandate.maxOrdersTotal),
    },
    {
      key: "exposure",
      label: "Net exposure",
      state: ceilingState(exposure, mandate.maxNetExposureBaseLots),
    },
    {
      key: "maintenance",
      label: "Maintenance ceiling",
      state: ceilingState(
        margin?.margin.maintenanceMarginQuoteLots ?? null,
        mandate.maxMaintenanceMarginQuoteLots,
      ),
    },
    {
      key: "free-floor",
      label: "Free collateral floor",
      state: floorState(
        margin?.margin.freeCollateralQuoteLots ?? null,
        mandate.minFreeCollateralQuoteLots,
      ),
    },
    {
      key: "collateral-floor",
      label: "Collateral floor",
      state: floorState(
        margin?.margin.collateralQuoteLots ?? null,
        mandate.minCollateralQuoteLots,
      ),
    },
  ];
}

const tone: Record<
  ConstraintState,
  { text: string; bar: string; label: string }
> = {
  healthy: { text: "text-accent", bar: "bg-accent", label: "Healthy" },
  near: { text: "text-warning", bar: "bg-warning", label: "Near limit" },
  breached: { text: "text-danger", bar: "bg-danger", label: "Breached" },
  unconfigured: { text: "text-muted", bar: "bg-line-strong", label: "Unconfigured" },
  unavailable: { text: "text-muted", bar: "bg-faint/60", label: "Unavailable" },
};

export function ConstraintSummary({ states }: { states: ConstraintStateRow[] }) {
  const counts = states.reduce(
    (acc, row) => {
      acc[row.state] += 1;
      return acc;
    },
    { healthy: 0, near: 0, breached: 0, unconfigured: 0, unavailable: 0 } satisfies Record<
      ConstraintState,
      number
    >,
  );
  const total = states.length;

  return (
    <div className="border-b border-line px-4 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[11px] font-medium text-ink">Measurable constraint state</h3>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10px]">
          {(["healthy", "near", "breached", "unconfigured", "unavailable"] as const).map(
            (state) => (
              <span
                key={state}
                className={cn("inline-flex items-center gap-1.5", tone[state].text)}
              >
                <span className={cn("h-1.5 w-1.5", tone[state].bar)} aria-hidden="true" />
                {tone[state].label} {counts[state]}
              </span>
            ),
          )}
        </div>
      </div>
      <div className="mt-2 flex h-1.5 overflow-hidden border border-line bg-raised" aria-hidden="true">
        {(["healthy", "near", "breached", "unconfigured", "unavailable"] as const).map((state) =>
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
        Counts cover order capacity, net exposure, maintenance ceiling, free-collateral floor and
        collateral floor only. Per-order caps and permission flags are rules, not utilization.
        Unconfigured and unavailable are not healthy.
      </p>
    </div>
  );
}
