import { toBigInt } from "@/lib/format";

/**
 * A minimum rather than a ceiling: healthy means the actual value stays above
 * the configured floor. No arbitrary headroom threshold is invented.
 */
export function FloorRail({
  label,
  actual,
  floor,
  unit,
  format,
  note,
}: {
  label: string;
  actual: string;
  floor: string;
  unit: string;
  format: (value: string) => string;
  note?: string;
}) {
  const actualValue = toBigInt(actual);
  const floorValue = toBigInt(floor);
  const healthy = actualValue >= floorValue;
  const headroom = healthy ? actualValue - floorValue : 0n;
  const shortfall = healthy ? 0n : floorValue - actualValue;
  const fill =
    floorValue === 0n ? 0 : Math.min(100, Number((actualValue * 100n) / floorValue));

  return (
    <div className="py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="flex items-center gap-2 text-[12px] font-medium text-ink">
          <span
            className={healthy ? "h-1.5 w-1.5 bg-accent" : "h-1.5 w-1.5 bg-danger"}
            aria-hidden="true"
          />
          {label}
        </span>
        <span className="flex items-baseline gap-2">
          <span className="mono text-[11px] text-ink">
            {format(actual)}
            <span className="text-faint"> / floor {format(floor)}</span>
          </span>
          <span
            className={
              healthy
                ? "text-[10px] font-medium text-accent"
                : "text-[10px] font-medium text-danger"
            }
          >
            {healthy ? "Above floor" : "Below floor"}
          </span>
        </span>
      </div>
      <div
        className="relative mt-2 h-2 overflow-hidden border border-line bg-raised"
        role="meter"
        aria-label={`${label}: ${format(actual)} ${unit} against a floor of ${format(floor)} ${unit}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(100, fill)}
      >
        <div
          className={healthy ? "h-full bg-accent/85" : "h-full bg-danger/85"}
          style={{ width: `${Math.min(100, fill)}%` }}
        />
        <span className="absolute inset-y-0 left-[99%] w-px bg-background/70" aria-hidden="true" />
      </div>
      <div className="mt-1.5 flex flex-wrap justify-between gap-x-3 gap-y-1 text-[10px] text-muted">
        <span className="mono">
          {healthy ? "At or above the configured floor" : "Floor breached"}
        </span>
        <span className="mono">
          {healthy
            ? `${format(headroom.toString())} ${unit} above`
            : `${format(shortfall.toString())} ${unit} short`}
        </span>
      </div>
      {note ? <p className="mt-1 text-[10px] leading-4 text-faint">{note}</p> : null}
    </div>
  );
}
