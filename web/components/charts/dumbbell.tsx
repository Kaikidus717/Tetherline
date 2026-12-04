import { deltaBigInt, safeChartNumber } from "@/lib/exact";
import { cn } from "@/lib/utils";

export interface DumbbellRow {
  label: string;
  pre: string;
  post: string | null;
  format: (value: string) => string;
  group: "quote" | "position";
}

const postFill = {
  preview: "bg-warning border-warning",
  committed: "bg-success border-success",
  attempted: "bg-danger border-danger",
} as const;

/**
 * C6: one row per metric, hollow dot before, filled dot after, connector and
 * signed delta. Geometry uses safeChartNumber; every displayed value is the
 * exact source string. Attempted values are drawn dashed and labelled.
 */
export function Dumbbell({
  rows,
  postLabel,
  postKind,
}: {
  rows: DumbbellRow[];
  postLabel: string;
  postKind: "preview" | "committed" | "attempted";
}) {
  const scales: Record<"quote" | "position", { min: number; max: number }> = {
    quote: { min: Infinity, max: -Infinity },
    position: { min: Infinity, max: -Infinity },
  };

  const geometry = rows.map((row) => {
    const pre = safeChartNumber(row.pre, 0);
    const post = row.post === null ? null : safeChartNumber(row.post, 0);
    for (const value of [pre, post]) {
      if (value === null) continue;
      const scale = scales[row.group];
      if (value < scale.min) scale.min = value;
      if (value > scale.max) scale.max = value;
    }
    return { pre, post };
  });

  const position = (group: DumbbellRow["group"], value: number | null) => {
    if (value === null) return null;
    const { min, max } = scales[group];
    if (!Number.isFinite(min) || !Number.isFinite(max)) return 50;
    if (max === min) return 50;
    return 6 + ((value - min) / (max - min)) * 88;
  };

  return (
    <div>
      <div className="hidden grid-cols-[minmax(140px,200px)_minmax(0,1fr)_auto] items-baseline gap-4 border-b border-line px-4 py-2 text-[12px] text-faint sm:grid">
        <span>Metric</span>
        <span>
          Before → {postLabel}
          {postKind === "attempted" ? (
            <span className="ml-2 text-faint/80">· attempted values are not account state</span>
          ) : null}
        </span>
        <span className="text-right">Delta</span>
      </div>
      <div className="divide-y divide-line">
        {rows.map((row, index) => {
          const { pre, post } = geometry[index];
          const delta = deltaBigInt(row.pre, row.post);
          const prePos = position(row.group, pre);
          const postPos = position(row.group, post);
          const unreachable = pre === null || (row.post !== null && post === null);
          return (
            <DumbbellRowView
              key={row.label}
              row={row}
              delta={delta}
              prePos={prePos}
              postPos={postPos}
              unreachable={unreachable}
              postLabel={postLabel}
              postKind={postKind}
            />
          );
        })}
      </div>
    </div>
  );
}

function DumbbellRowView({
  row,
  delta,
  prePos,
  postPos,
  unreachable,
  postLabel,
  postKind,
}: {
  row: DumbbellRow;
  delta: bigint | null;
  prePos: number | null;
  postPos: number | null;
  unreachable: boolean;
  postLabel: string;
  postKind: "preview" | "committed" | "attempted";
}) {
  return (
    <div className="grid gap-1 px-4 py-3 sm:grid-cols-[minmax(140px,200px)_minmax(0,1fr)_auto] sm:items-center sm:gap-4">
      <span className="text-[14px] text-muted">{row.label}</span>

      {unreachable ? (
        <span className="text-[12px] text-faint">
          Chart omitted: a value exceeds the safe integer range.
        </span>
      ) : (
        <div
          className="relative h-7"
          role="img"
          aria-label={`${row.label}: before ${row.format(row.pre)}, ${postLabel.toLowerCase()} ${
            row.post === null ? "not returned" : row.format(row.post)
          }`}
        >
          <div
            className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-line"
            aria-hidden="true"
          />
          {prePos !== null && postPos !== null ? (
            <div
              className={cn(
                "absolute top-1/2 -translate-y-1/2",
                postKind === "attempted"
                  ? "border-t-2 border-dashed border-danger/60"
                  : "h-0.5 bg-line-strong",
              )}
              style={{
                left: `${Math.min(prePos, postPos)}%`,
                width: `${Math.abs(postPos - prePos)}%`,
              }}
              aria-hidden="true"
            />
          ) : null}
          {prePos !== null ? (
            <span
              className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-muted bg-background"
              style={{ left: `${prePos}%` }}
              aria-hidden="true"
            />
          ) : null}
          {postPos !== null ? (
            <span
              className={cn(
                "absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border",
                postFill[postKind],
              )}
              style={{ left: `${postPos}%` }}
              aria-hidden="true"
            />
          ) : null}
        </div>
      )}

      <span
        className={cn(
          "text-right text-[13px] tnum",
          delta === null
            ? "text-faint"
            : delta === 0n
              ? "text-muted"
              : postKind === "attempted"
                ? "text-danger"
                : "text-ink",
        )}
      >
        {delta === null
          ? row.post === null
            ? "not returned"
            : "—"
          : delta === 0n
            ? "no change"
            : `${delta > 0n ? "+" : ""}${row.format(delta.toString())}`}
      </span>

      <span className="text-[12px] text-faint tnum sm:col-span-2 sm:col-start-2">
        {row.format(row.pre)}
        <span className="mx-1.5 text-faint/70">→</span>
        {row.post === null ? "not returned" : row.format(row.post)}
      </span>
    </div>
  );
}
