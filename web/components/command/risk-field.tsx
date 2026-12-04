import { FloorRail } from "@/components/shared/floor-rail";
import { LimitRail } from "@/components/shared/limit-rail";
import type { LimitsResponse, MarginResponse, PositionResponse, SessionInfo } from "@/lib/api";
import { formatBaseLots, formatQuoteLots, isU64Max, toBigInt } from "@/lib/format";

/**
 * Deliberately selective Command Center overview. It shows measurable
 * constraints only; per-order caps, permission flags and the full constraint
 * map live on Risk & Mandates.
 */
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

  const exposure =
    position?.position === undefined
      ? null
      : (() => {
          const raw = toBigInt(position.position.baseLots);
          return (raw < 0n ? -raw : raw).toString();
        })();
  const freeFloor = mandate.minFreeCollateralQuoteLots;

  return (
    <div className="divide-y divide-line px-4">
      <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
        <p className="max-w-[62ch] text-[10.5px] leading-4 text-faint">
          Configured ceilings and floors against current sandbox readings. Ceilings warn at 80%
          and breach at 100%. Missing readings are not evaluated.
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
            : exposure === null
              ? "Position read unavailable; exposure is not evaluated."
              : undefined
        }
      />
      <LimitRail
        label="Maintenance margin"
        actual={margin?.margin.maintenanceMarginQuoteLots ?? null}
        limit={mandate.maxMaintenanceMarginQuoteLots}
        unit="quote"
        format={(value) => formatQuoteLots(value, decimals)}
        note={
          isU64Max(mandate.maxMaintenanceMarginQuoteLots)
            ? "The mandate does not configure a maintenance ceiling."
            : !margin
              ? "Hawkeye margin read unavailable; maintenance is not evaluated."
              : undefined
        }
      />

      {freeFloor !== "0" ? (
        <FloorRail
          label="Free collateral floor"
          actual={margin?.margin.freeCollateralQuoteLots ?? null}
          floor={freeFloor}
          unit="quote"
          format={(value) => formatQuoteLots(value, decimals)}
          note={!margin ? "Hawkeye margin read unavailable; the floor is not evaluated." : undefined}
        />
      ) : null}

      <div className="py-2.5">
        <p className="text-[10px] leading-4 text-faint">
          Overview only. Per-order caps, permission flags and collateral floors are on the full
          constraint map.
        </p>
      </div>
    </div>
  );
}
