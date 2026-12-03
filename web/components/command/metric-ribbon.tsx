import type { MarginResponse, PositionResponse, SessionInfo } from "@/lib/api";
import { formatBaseLots, formatQuoteLots } from "@/lib/format";

interface MetricRibbonProps {
  session: SessionInfo | null;
  margin: MarginResponse | undefined;
  position: PositionResponse | undefined;
}

function Metric({
  label,
  value,
  unit,
  detail,
  unavailable = false,
}: {
  label: string;
  value: string;
  unit?: string;
  detail: string;
  unavailable?: boolean;
}) {
  return (
    <div className="min-w-0 px-4 py-4 first:pl-0 last:pr-0 sm:px-5">
      <div className="text-[11px] text-muted">{label}</div>
      <div className="mt-2 flex flex-wrap items-baseline gap-1.5">
        <span
          className={
            unavailable
              ? "mono text-[22px] leading-none tracking-[-0.02em] text-faint"
              : "mono text-[26px] leading-none tracking-[-0.03em] text-ink"
          }
        >
          {unavailable ? "Unavailable" : value}
        </span>
        {!unavailable && unit ? (
          <span className="text-[10px] text-faint">{unit}</span>
        ) : null}
      </div>
      <p className="mt-2 text-[10.5px] leading-4 text-muted">{detail}</p>
    </div>
  );
}

export function MetricRibbon({ session, margin, position }: MetricRibbonProps) {
  const decimals = session?.market.quoteDecimals ?? 0;
  const m = margin?.margin;

  return (
    <div className="grid grid-cols-2 divide-y divide-line border-b border-line md:grid-cols-4 md:divide-x md:divide-y-0">
      <Metric
        label="Free collateral"
        value={m ? formatQuoteLots(m.freeCollateralQuoteLots, decimals) : "—"}
        unit="quote"
        detail={m ? "Available after current margin" : "No active session"}
        unavailable={!m}
      />
      <Metric
        label="Initial margin"
        value={m ? formatQuoteLots(m.initialMarginQuoteLots, decimals) : "—"}
        unit="quote"
        detail={m ? "Required to hold the current position" : "No active session"}
        unavailable={!m}
      />
      <Metric
        label="Maintenance margin"
        value={m ? formatQuoteLots(m.maintenanceMarginQuoteLots, decimals) : "—"}
        unit="quote"
        detail={m ? "Hawkeye maintenance requirement" : "No active session"}
        unavailable={!m}
      />
      <Metric
        label="Net exposure"
        value={position?.position ? formatBaseLots(position.position.baseLots) : "—"}
        unit="base lots"
        detail={
          position?.position
            ? `Mark ${formatBaseLots(position.position.markPriceTicks)} ticks`
            : "No active session"
        }
        unavailable={!position?.position}
      />
    </div>
  );
}
