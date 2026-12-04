import { formatInteger, isU64Max, ratioPercent, toBigInt } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface BulletRow {
  label: string;
  actual: string | null;
  limit: string | null;
  unit: string;
  format?: (value: string) => string;
}

const toneBar = {
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
} as const;

/**
 * C2: actual against a configured ceiling, with 80% and 100% ticks. A missing
 * reading and an absent ceiling are both neutral: neither is a healthy
 * utilization.
 */
export function BulletBars({ rows }: { rows: BulletRow[] }) {
  return (
    <div className="divide-y divide-line">
      {rows.map((row) => {
        const format = row.format ?? formatInteger;
        const unlimited = !row.limit || isU64Max(row.limit);
        const percent =
          !unlimited && row.actual !== null ? ratioPercent(row.actual, row.limit!) : null;
        const headroom =
          !unlimited && row.actual !== null
            ? (() => {
                const limit = toBigInt(row.limit!);
                const actual = toBigInt(row.actual!);
                return (limit > actual ? limit - actual : 0n).toString();
              })()
            : null;
        const tone =
          percent === null ? null : percent >= 100 ? "danger" : percent >= 80 ? "warning" : "success";

        return (
          <div key={row.label} className="py-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <span className="text-[14px] font-medium text-ink">{row.label}</span>
              <span className="text-[13px] text-muted tnum">
                {row.actual === null ? "Unavailable" : format(row.actual)}
                <span className="text-faint">
                  {" "}
                  / {unlimited ? "no limit" : format(row.limit!)} {row.unit}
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
                row.actual === null
                  ? "unavailable"
                  : unlimited
                    ? "no limit set"
                    : `${percent!.toFixed(1)} percent of limit`
              }`}
            >
              {percent !== null && tone ? (
                <div
                  className={cn("h-full rounded-full", toneBar[tone])}
                  style={{ width: `${Math.min(100, percent)}%` }}
                />
              ) : null}
              <span className="absolute inset-y-0 left-[80%] w-px bg-ink/25" aria-hidden="true" />
              <span className="absolute inset-y-0 left-[99%] w-px bg-ink/40" aria-hidden="true" />
            </div>
            <div className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-[12px] text-faint">
              <span>
                {unlimited
                  ? "No limit set"
                  : row.actual === null
                    ? "Not evaluated"
                    : percent! > 999
                      ? ">999% used"
                      : `${percent!.toFixed(1)}% used`}
              </span>
              <span>
                {unlimited || row.actual === null
                  ? "—"
                  : headroom === "0"
                    ? "No headroom"
                    : `${format(headroom!)} ${row.unit} headroom`}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
