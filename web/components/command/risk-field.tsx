import { FloorRail } from "@/components/shared/floor-rail";
import { LimitRail } from "@/components/shared/limit-rail";
import type { LimitsResponse, MarginResponse, PositionResponse, SessionInfo } from "@/lib/api";
import { formatBaseLots, formatQuoteLots, isU64Max, toBigInt } from "@/lib/format";

export function RiskField({
  session,
  limits,
  margin,
  position,
}: {
  session: SessionInfo | null;
  limits: LimitsResponse | undefined;
  margin: MarginResponse | undefined;
  position: PositionResponse | undefined;
}) {
  const mandate = limits?.mandate;
  const decimals = session?.market.quoteDecimals ?? 0;

  if (!mandate) {
    return (
      <div className="px-4 py-8 text-[12px] leading-5 text-muted">
        Risk utilization appears after a session starts. No value is inferred while
        disconnected.
      </div>
    );
  }

  const rawExposure = position?.position ? toBigInt(position.position.baseLots) : 0n;
  const exposure = (rawExposure < 0n ? -rawExposure : rawExposure).toString();
  const freeFloor = mandate.minFreeCollateralQuoteLots;
  const collateralFloor = mandate.minCollateralQuoteLots;

  return (
    <div className="divide-y divide-line px-4">
      <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
        <p className="text-[10.5px] leading-4 text-faint">
          Current readings from the mandate and Hawkeye. Ceilings warn at 80% and breach at
          100%.
        </p>
        <span className="mono text-[10px] text-faint">actual / limit</span>
      </div>

      <LimitRail
        label="Order capacity"
        actual={mandate.ordersUsed}
        limit={mandate.maxOrdersTotal}
        unit="orders"
      />
      <LimitRail
        label="Net exposure"
        actual={exposure}
        limit={mandate.maxNetExposureBaseLots}
        unit="base lots"
        format={formatBaseLots}
        note={
          isU64Max(mandate.maxNetExposureBaseLots)
            ? "The mandate does not configure an exposure ceiling."
            : undefined
        }
      />
      <LimitRail
        label="Maintenance margin"
        actual={margin?.margin.maintenanceMarginQuoteLots ?? "0"}
        limit={mandate.maxMaintenanceMarginQuoteLots}
        unit="quote"
        format={(value) => formatQuoteLots(value, decimals)}
        note={
          isU64Max(mandate.maxMaintenanceMarginQuoteLots)
            ? "The mandate does not configure a maintenance ceiling."
            : undefined
        }
      />

      {freeFloor !== "0" ? (
        <FloorRail
          label="Free collateral floor"
          actual={margin?.margin.freeCollateralQuoteLots ?? "0"}
          floor={freeFloor}
          unit="quote"
          format={(value) => formatQuoteLots(value, decimals)}
        />
      ) : null}

      {collateralFloor !== "0" ? (
        <FloorRail
          label="Collateral floor"
          actual={margin?.margin.collateralQuoteLots ?? "0"}
          floor={collateralFloor}
          unit="quote"
          format={(value) => formatQuoteLots(value, decimals)}
          note="The fixture's collateral floor is a minimum returned by the mandate, not a target."
        />
      ) : null}
    </div>
  );
}
