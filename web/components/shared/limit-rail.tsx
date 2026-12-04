import { cn } from "@/lib/utils";
import { formatInteger, isU64Max, ratioPercent, toBigInt } from "@/lib/format";

interface LimitRailProps {
  label: string;
  actual: string | null;
  limit: string | null;
  unit: string;
  format?: (value: string) => string;
  note?: string;
  className?: string;
}

/**
 * Actual against a configured ceiling, using only values in the same unit.
 * A missing reading is "Reading unavailable"; an absent ceiling is "No
 * configured ceiling". Neither is a healthy utilization.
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
  const actualValue = actual === null ? null : toBigInt(actual);
  const limitValue = unlimited || !limit ? null : toBigInt(limit);
  const evaluated = actualValue !== null && limitValue !== null;
  const percent = evaluated ? ratioPercent(actualValue!, limitValue!) : null;
  const headroom =
    evaluated && limitValue! > actualValue! ? limitValue! - actualValue! : evaluated ? 0n : null;
  const tone =
    percent === null
      ? "neutral"
      : percent >= 100
        ? "danger"
        : percent >= 80
          ? "warning"
          : "accent";
  const status = unlimited
    ? "No configured ceiling"
    : actualValue === null
      ? "Reading unavailable"
      : percent! >= 100
        ? "Breached"
        : percent! >= 80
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
            {actualValue === null ? "not read" : format(actualValue.toString())}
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
        role={evaluated ? "progressbar" : undefined}
        aria-label={
          evaluated
            ? `${label}: ${status}, ${format(actualValue!.toString())} of ${format(limitValue!.toString())} ${unit}`
            : `${label}: ${status}`
        }
        aria-valuemin={evaluated ? 0 : undefined}
        aria-valuemax={evaluated ? 100 : undefined}
        aria-valuenow={
          evaluated ? Math.round(Math.min(100, percent!)) : undefined
        }
      >
        {evaluated ? (
          <>
            <div
              className={cn(
                "h-full transition-[width] duration-150",
                tone === "accent" && "bg-accent/85",
                tone === "warning" && "bg-warning/85",
                tone === "danger" && "bg-danger/85",
              )}
              style={{ width: `${Math.min(100, percent!)}%` }}
            />
            <span
              className="absolute inset-y-0 left-[80%] w-px bg-background/70"
              aria-hidden="true"
            />
            <span
              className="absolute inset-y-0 left-[99%] w-px bg-background/70"
              aria-hidden="true"
            />
          </>
        ) : (
          <div className="absolute inset-0 flex items-center">
            <div
              className={cn(
                "h-px w-full",
                actualValue === null ? "bg-line-strong" : "bg-faint/40",
              )}
              aria-hidden="true"
            />
          </div>
        )}
      </div>

      <div className="mt-1.5 flex flex-wrap justify-between gap-x-3 gap-y-1 text-[10px] text-muted">
        <span className="mono">
          {unlimited
            ? `${unit} · no ceiling`
            : actualValue === null
              ? "Not evaluated"
              : `${percent!.toFixed(1)}% used`}
        </span>
        <span className="mono">
          {unlimited
            ? "No utilization calculated"
            : actualValue === null
              ? "No status inferred"
              : headroom === 0n
                ? "No headroom"
                : `${format(headroom!.toString())} ${unit} headroom`}
        </span>
      </div>
      {note ? <p className="mt-1 text-[10px] leading-4 text-faint">{note}</p> : null}
    </div>
  );
}
