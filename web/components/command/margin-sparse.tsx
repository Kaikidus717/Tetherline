import type { MarginObservation } from "@/lib/stores/observation-store";
import { formatClock, formatQuoteLots } from "@/lib/format";

const series = [
  { key: "collateral", label: "Collateral" },
  { key: "free", label: "Free collateral" },
  { key: "initial", label: "Initial margin" },
  { key: "maintenance", label: "Maintenance margin" },
] as const;

export function MarginSparse({
  observations,
  decimals,
}: {
  observations: MarginObservation[];
  decimals: number;
}) {
  if (observations.length === 0) {
    return (
      <p className="px-4 py-6 text-[12px] leading-5 text-muted">
        Start a session to collect session-local margin observations. No values are inferred
        before the first genuine read.
      </p>
    );
  }

  if (observations.length === 1) {
    const only = observations[0];
    return (
      <div className="px-4 py-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-[11px] text-ink">Snapshot</span>
          <span className="mono text-[10px] text-faint">
            {formatClock(only.timestamp)} · 1 observation
          </span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
          {series.map((item) => (
            <div key={item.key}>
              <div className="text-[10px] text-faint">{item.label}</div>
              <div className="mono mt-0.5 text-[12px] text-ink">
                {formatQuoteLots(only[item.key], decimals)}
              </div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[10px] leading-4 text-faint">
          One read is a snapshot, not a trend. A second read is required before any change is
          shown.
        </p>
      </div>
    );
  }

  const first = observations[0];
  const last = observations[observations.length - 1];
  const changes = series
    .map((item) => {
      const delta = BigInt(last[item.key]) - BigInt(first[item.key]);
      return { ...item, first: first[item.key], last: last[item.key], delta };
    })
    .filter((item) => item.delta !== 0n);

  return (
    <div className="px-4 py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-[11px] text-ink">
          {observations.length} reads · point-to-point change
        </span>
        <span className="mono text-[10px] text-faint">
          {formatClock(first.timestamp)} → {formatClock(last.timestamp)}
        </span>
      </div>

      {changes.length === 0 ? (
        <p className="mt-3 text-[11px] leading-5 text-muted">
          No measured change in collateral, free collateral, initial margin or maintenance
          margin across these {observations.length} reads.
        </p>
      ) : (
        <div className="mt-2 divide-y divide-line border-y border-line">
          {changes.map((item) => (
            <div key={item.key} className="grid gap-1 py-2 sm:grid-cols-[1fr_auto_auto_auto] sm:items-baseline sm:gap-4">
              <span className="text-[11px] text-muted">{item.label}</span>
              <span className="mono text-[10.5px] text-muted">
                {formatQuoteLots(item.first, decimals)}
              </span>
              <span className="mono text-[10.5px] text-ink">
                {formatQuoteLots(item.last, decimals)}
              </span>
              <span className="mono text-[10.5px] text-ink sm:text-right">
                {item.delta > 0n ? "+" : ""}
                {formatQuoteLots(item.delta, decimals)}
              </span>
            </div>
          ))}
        </div>
      )}
      <p className="mt-2 text-[10px] leading-4 text-faint">
        Sparse session observations only. No interpolation, smoothing or historical claim.
      </p>
    </div>
  );
}
