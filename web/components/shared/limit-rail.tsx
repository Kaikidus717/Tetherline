import { cn } from "@/lib/utils";
import { formatInteger, isU64Max, ratioPercent, toBigInt } from "@/lib/format";

interface LimitRailProps {
  label: string;
  actual: string;
  limit: string | null;
  unit: string;
  format?: (value: string) => string;
  note?: string;
  className?: string;
}

/**
 * Actual against a configured ceiling, using only values in the same unit.
 * If the mandate disabled the ceiling, the rail states that instead of
 * drawing a fabricated utilization.
 */
export function LimitRail({
  label,
  actual,
  limit,
  unit,
  format = formatInteger,
  note,
  className,
}: LimitRailProps) {
  const unlimited = !limit || isU64Max(limit);
  const actualValue = toBigInt(actual);
  const limitValue = unlimited || !limit ? null : toBigInt(limit);
  const percent = limitValue === null ? null : ratioPercent(actualValue, limitValue);
  const headroom =
    limitValue === null
      ? null
      : limitValue > actualValue
        ? limitValue - actualValue
        : 0n;
  const tone =
    percent === null
      ? "neutral"
      : percent >= 100
        ? "danger"
        : percent >= 80
          ? "warning"
          : "accent";
  const status =
    percent === null
      ? "No ceiling"
      : percent >= 100
        ? "Breached"
        : percent >= 80
          ? "Near limit"
          : "Healthy";

  return (
    <div className={cn("py-3", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="flex items-center gap-2 text-[12px] font-medium text-ink">
          <span
            className={cn(
              "h-1.5 w-1.5 shrink-0",
              tone === "accent" && "bg-accent",
              tone === "warning" && "bg-warning",
              tone === "danger" && "bg-danger",
              tone === "neutral" && "bg-faint",
            )}
            aria-hidden="true"
          />
          {label}
        </span>
        <span className="flex items-baseline gap-2">
          <span className="mono text-[11px] text-ink">
            {format(actualValue.toString())}
            <span className="text-faint">
              {" "}
              / {unlimited ? "no ceiling" : format(limitValue!.toString())}
            </span>
          </span>
          <span
            className={cn(
              "text-[10px] font-medium",
              tone === "accent" && "text-accent",
              tone === "warning" && "text-warning",
              tone === "danger" && "text-danger",
              tone === "neutral" && "text-muted",
            )}
          >
            {status}
          </span>
        </span>
      </div>

      <div
        className="relative mt-2 h-2 overflow-hidden border border-line bg-raised"
        role="progressbar"
        aria-label={`${label}: ${status}, ${format(actualValue.toString())} of ${
          unlimited ? "no configured ceiling" : format(limitValue!.toString())
        } ${unit}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent === null ? undefined : Math.round(Math.min(100, percent))}
      >
        <div
          className={cn(
            "h-full transition-[width] duration-150",
            tone === "accent" && "bg-accent/85",
            tone === "warning" && "bg-warning/85",
            tone === "danger" && "bg-danger/85",
            tone === "neutral" && "bg-faint/40",
          )}
          style={{ width: `${percent === null ? 0 : Math.min(100, percent)}%` }}
        />
        {percent === null ? (
          <div className="absolute inset-0 flex items-center">
            <div className="h-px w-full bg-line-strong" aria-hidden="true" />
          </div>
        ) : (
          <>
            <span
              className="absolute inset-y-0 left-[80%] w-px bg-background/70"
              aria-hidden="true"
            />
            <span
              className="absolute inset-y-0 left-[99%] w-px bg-background/70"
              aria-hidden="true"
            />
          </>
        )}
      </div>

      <div className="mt-1.5 flex flex-wrap justify-between gap-x-3 gap-y-1 text-[10px] text-muted">
        <span className="mono">
          {percent === null ? `${unit} · unlimited` : `${percent.toFixed(1)}% used`}
        </span>
        <span className="mono">
          {headroom === null
            ? "No configured ceiling"
            : headroom === 0n
              ? "No headroom"
              : `${format(headroom.toString())} ${unit} headroom`}
        </span>
      </div>
      {note ? <p className="mt-1 text-[10px] leading-4 text-faint">{note}</p> : null}
    </div>
  );
}
