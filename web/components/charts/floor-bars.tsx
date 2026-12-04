import { formatInteger, ratioPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface FloorRow {
  label: string;
  actual: string | null;
  floor: string;
  unit: string;
  format?: (value: string) => string;
}

/** C3: current reading against a configured minimum. */
export function FloorBars({ rows }: { rows: FloorRow[] }) {
  return (
    <div className="divide-y divide-line">
      {rows.map((row) => {
        const format = row.format ?? formatInteger;
        const disabled = row.floor === "0";
        const percent = disabled || row.actual === null ? null : ratioPercent(row.actual, row.floor);
        const above = percent !== null && percent >= 100;

        return (
          <div key={row.label} className="py-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <span className="text-[14px] font-medium text-ink">{row.label}</span>
              <span className="text-[13px] text-muted tnum">
                {row.actual === null ? "Unavailable" : format(row.actual)}
                <span className="text-faint">
                  {" "}
                  / floor {disabled ? "none" : format(row.floor)} {disabled ? "" : row.unit}
                </span>
              </span>
            </div>
            <div
              className="relative mt-2 h-2.5 overflow-hidden rounded-full bg-raised"
              role={percent !== null ? "progressbar" : undefined}
              aria-valuemin={percent !== null ? 0 : undefined}
              aria-valuemax={percent !== null ? 100 : undefined}
              aria-valuenow={percent !== null ? Math.round(Math.min(100, percent)) : undefined}
              aria-label={`${row.label}: ${
                disabled
                  ? "no floor set"
                  : row.actual === null
                    ? "unavailable"
                    : above
                      ? "at or above the floor"
                      : "below the floor"
              }`}
            >
              {percent !== null ? (
                <div
                  className={cn("h-full rounded-full", above ? "bg-success" : "bg-danger")}
                  style={{ width: `${Math.min(100, percent)}%` }}
                />
              ) : null}
              <span className="absolute inset-y-0 left-[99%] w-px bg-ink/40" aria-hidden="true" />
            </div>
            <div className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-[12px] text-faint">
              <span>
                {disabled
                  ? "No floor set"
                  : row.actual === null
                    ? "Not evaluated"
                    : above
                      ? "At or above the floor"
                      : "Below the floor"}
              </span>
              <span>
                {percent !== null
                  ? percent > 999
                    ? ">999% of floor"
                    : `${percent.toFixed(1)}% of floor`
                  : "—"}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
