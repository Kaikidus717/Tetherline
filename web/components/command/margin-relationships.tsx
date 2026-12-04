import type { Margin } from "@/lib/api";
import { formatQuoteLots, ratioPercent } from "@/lib/format";

/**
 * These values share the quote unit but are not additive: free collateral is
 * not a component that stacks with initial margin. This is a relationship
 * view, not a composition or a stack.
 */
export function MarginRelationships({
  margin,
  decimals,
}: {
  margin: Margin;
  decimals: number;
}) {
  const collateral = BigInt(margin.collateralQuoteLots);
  const free = BigInt(margin.freeCollateralQuoteLots);
  const initial = BigInt(margin.initialMarginQuoteLots);
  const maintenance = BigInt(margin.maintenanceMarginQuoteLots);
  const freeEqualsCollateral = free === collateral;
  const allFree = freeEqualsCollateral && initial === 0n && maintenance === 0n;

  const rows = [
    {
      label: "Free collateral",
      value: margin.freeCollateralQuoteLots,
      share: freeEqualsCollateral ? null : ratioPercent(free, collateral),
      relation: freeEqualsCollateral ? "Equals collateral" : "Share of collateral",
      color: "bg-accent",
    },
    {
      label: "Initial margin",
      value: margin.initialMarginQuoteLots,
      share: collateral > 0n ? ratioPercent(initial, collateral) : null,
      relation:
        initial === 0n
          ? "No initial margin required"
          : "Share of collateral",
      color: "bg-muted",
    },
    {
      label: "Maintenance margin",
      value: margin.maintenanceMarginQuoteLots,
      share: collateral > 0n ? ratioPercent(maintenance, collateral) : null,
      relation:
        maintenance === 0n
          ? "No maintenance requirement"
          : "Share of collateral",
      color: "bg-warning",
    },
  ];

  return (
    <div className="border-t border-line px-4 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[11px] font-medium text-ink">Margin relationships</h3>
        <span className="mono text-[10px] text-faint">quote · not additive</span>
      </div>

      <div className="mt-2 flex items-baseline justify-between gap-3 border-b border-line pb-2">
        <span className="text-[11px] text-muted">Collateral</span>
        <span className="mono text-[12px] text-ink">
          {formatQuoteLots(margin.collateralQuoteLots, decimals)}
        </span>
      </div>

      {allFree ? (
        <p className="pt-2 text-[11px] leading-5 text-muted">
          All collateral is free and no initial or maintenance margin is required in this
          read. There is no margin drawdown to compare.
        </p>
      ) : (
        <div className="space-y-2 pt-2">
          {rows.map((row) => (
            <div key={row.label} className="grid grid-cols-[1fr_auto] items-baseline gap-x-3">
              <div className="min-w-0">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[11px] text-muted">{row.label}</span>
                  <span className="mono text-[11px] text-ink">
                    {formatQuoteLots(row.value, decimals)}
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <div className="h-1 flex-1 border border-line bg-raised" aria-hidden="true">
                    <div
                      className={`h-full ${row.color}`}
                      style={{ width: `${row.share === null ? 0 : Math.min(100, row.share)}%` }}
                    />
                  </div>
                  <span className="w-[112px] shrink-0 text-right text-[10px] text-faint">
                    {row.share === null ? row.relation : `${row.relation} · ${row.share.toFixed(1)}%`}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
