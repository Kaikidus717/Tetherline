import { toBigInt } from "@/lib/format";

/**
 * A minimum rather than a ceiling. A configured floor with no reading is
 * "Reading unavailable", never "Below floor".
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
  actual: string | null;
  floor: string;
  unit: string;
  format: (value: string) => string;
  note?: string;
}) {
  const actualValue = actual === null ? null : toBigInt(actual);
  const floorValue = toBigInt(floor);
  const evaluated = actualValue !== null;
  const healthy = evaluated ? actualValue! >= floorValue : null;
  const headroom = evaluated && healthy ? actualValue! - floorValue : 0n;
  const shortfall = evaluated && !healthy ? floorValue - actualValue! : 0n;
  const fill =
    !evaluated || floorValue === 0n
      ? 0
      : Math.min(100, Number((actualValue! * 100n) / floorValue));

  return (
    <div className="py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="flex items-center gap-2 text-[12px] font-medium text-ink">
          <span
            className={
              !evaluated
                ? "h-1.5 w-1.5 bg-faint"
                : healthy
                  ? "h-1.5 w-1.5 bg-accent"
                  : "h-1.5 w-1.5 bg-danger"
            }
            aria-hidden="true"
          />
          {label}
        </span>
        <span className="flex items-baseline gap-2">
          <span className="mono text-[11px] text-ink">
            {evaluated ? format(actual!) : "not read"}
            <span className="text-faint"> / floor {format(floor)}</span>
          </span>
          <span
            className={
              !evaluated
                ? "text-[10px] font-medium text-muted"
                : healthy
                  ? "text-[10px] font-medium text-accent"
                  : "text-[10px] font-medium text-danger"
            }
          >
            {!evaluated ? "Reading unavailable" : healthy ? "Above floor" : "Below floor"}
          </span>
        </span>
      </div>
      <div
        className="relative mt-2 h-2 overflow-hidden border border-line bg-raised"
        role={evaluated ? "meter" : undefined}
        aria-label={
          evaluated
            ? `${label}: ${format(actual!)} ${unit} against a floor of ${format(floor)} ${unit}`
            : `${label}: reading unavailable; not evaluated`
        }
        aria-valuemin={evaluated ? 0 : undefined}
        aria-valuemax={evaluated ? 100 : undefined}
        aria-valuenow={evaluated ? Math.min(100, fill) : undefined}
      >
        {evaluated ? (
          <>
            <div
              className={healthy ? "h-full bg-accent/85" : "h-full bg-danger/85"}
              style={{ width: `${Math.min(100, fill)}%` }}
            />
            <span
              className="absolute inset-y-0 left-[99%] w-px bg-background/70"
              aria-hidden="true"
            />
          </>
        ) : (
          <div className="absolute inset-0 flex items-center">
            <div className="h-px w-full bg-line-strong" aria-hidden="true" />
          </div>
        )}
      </div>
      <div className="mt-1.5 flex flex-wrap justify-between gap-x-3 gap-y-1 text-[10px] text-muted">
        <span className="mono">
          {evaluated
            ? healthy
              ? "At or above the configured floor"
              : "Floor breached"
            : "Not evaluated"}
        </span>
        <span className="mono">
          {!evaluated
            ? "No status inferred"
            : healthy
              ? `${format(headroom.toString())} ${unit} above`
              : `${format(shortfall.toString())} ${unit} short`}
        </span>
      </div>
      {note ? <p className="mt-1 text-[10px] leading-4 text-faint">{note}</p> : null}
    </div>
  );
}
