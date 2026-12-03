import type { Margin } from "@/lib/api";
import { formatQuoteLots } from "@/lib/format";

/**
 * All four values are in the same quote unit and share one scale. They are not
 * additive, so this is a comparison of absolute requirements, not a pie.
 */
export function MarginComposition({
  margin,
  decimals,
}: {
  margin: Margin;
  decimals: number;
}) {
  const rows = [
    { label: "Collateral", value: margin.collateralQuoteLots, color: "bg-blue-bright" },
    { label: "Free collateral", value: margin.freeCollateralQuoteLots, color: "bg-accent" },
    { label: "Initial margin", value: margin.initialMarginQuoteLots, color: "bg-muted" },
    { label: "Maintenance margin", value: margin.maintenanceMarginQuoteLots, color: "bg-warning" },
  ];
  const scale = Number(BigInt(margin.collateralQuoteLots));

  return (
    <div className="border-t border-line px-4 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[11px] font-medium text-ink">Margin composition</h3>
        <span className="mono text-[10px] text-faint">
          quote · one scale · values are not additive
        </span>
      </div>
      <div className="mt-2 space-y-2">
        {rows.map((row) => {
          const value = Number(BigInt(row.value));
          const width = scale > 0 ? Math.min(100, (value / scale) * 100) : 0;
          return (
            <div key={row.label} className="grid grid-cols-[124px_1fr_auto] items-center gap-3">
              <span className="text-[11px] text-muted">{row.label}</span>
              <div className="h-1.5 border border-line bg-raised" aria-hidden="true">
                <div className={`h-full ${row.color}`} style={{ width: `${width}%` }} />
              </div>
              <span className="mono text-right text-[11px] text-ink">
                {formatQuoteLots(row.value, decimals)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
