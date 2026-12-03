import type { Refusal } from "@/lib/api";
import { cn } from "@/lib/utils";

export interface PrePostMetric {
  label: string;
  pre: number;
  post: number | null;
  format: (value: number) => string;
  group: "quote" | "position";
}

export type PostKind = "preview" | "committed" | "attempted";

/**
 * A change-focused PRE/POST comparison. Absolute account values are shown
 * exactly; each delta bar is scaled to the largest change in its unit group,
 * so a small movement on a large balance remains visible. A rejected attempt
 * also surfaces the failed constraint and separates the returned POST from the
 * verified final state.
 */
export function StateBoundary({
  metrics,
  postKind,
  finalVerified = false,
  refusal = null,
}: {
  metrics: PrePostMetric[];
  postKind: PostKind;
  finalVerified?: boolean;
  refusal?: Refusal | null;
}) {
  if (metrics.length === 0) return null;

  const postLabel =
    postKind === "preview" ? "Preview" : postKind === "committed" ? "Committed" : "Attempted";
  const postTone =
    postKind === "preview"
      ? "bg-warning/85"
      : postKind === "committed"
        ? "bg-accent/85"
        : "bg-danger/75";

  const groupMax = metrics.reduce<Record<"quote" | "position", number>>(
    (acc, metric) => {
      if (metric.post !== null) {
        acc[metric.group] = Math.max(acc[metric.group], Math.abs(metric.post - metric.pre));
      }
      return acc;
    },
    { quote: 0, position: 0 },
  );
  const allReturnedPostEqualPre =
    metrics.every((metric) => metric.post === null || metric.post === metric.pre) &&
    metrics.some((metric) => metric.post !== null);
  const seenGroups = new Set<string>();

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <div>
          <h2 className="text-[12.5px] font-semibold text-ink">PRE / POST state boundary</h2>
          <p className="mt-0.5 text-[10.5px] text-faint">
            {postKind === "preview"
              ? "Right side: read-only preview, not committed account state."
              : postKind === "committed"
                ? "Right side: actual post-trade state returned by the commit."
                : "Right side: response POST before rejection. Final state is verified below."}
          </p>
        </div>
        <div className="flex items-center gap-3 text-[10px]">
          <span className="inline-flex items-center gap-1.5 text-muted">
            <span className="h-1.5 w-3 bg-muted/60" aria-hidden="true" />
            PRE
          </span>
          <span className="inline-flex items-center gap-1.5 text-muted">
            <span className={cn("h-1.5 w-3", postTone)} aria-hidden="true" />
            {postLabel}
          </span>
          <span className="text-faint">Δ bar · change, not level</span>
        </div>
      </div>

      <div className="hidden grid-cols-[minmax(0,1fr)_72px_minmax(0,1fr)_72px] items-baseline gap-3 border-b border-line px-4 py-1.5 text-[10px] text-faint sm:grid">
        <span>Metric</span>
        <span className="text-right">PRE</span>
        <span>{postLabel}</span>
        <span className="text-right">Delta</span>
      </div>

      <div className="divide-y divide-line">
        {metrics.map((metric) => {
          const delta =
            metric.post === null ? null : Number((metric.post - metric.pre).toFixed(6));
          const max = groupMax[metric.group];
          const showGroupCaption = !seenGroups.has(metric.group);
          if (showGroupCaption) seenGroups.add(metric.group);
          const barWidth =
            delta === null || delta === 0 || max === 0
              ? 0
              : Math.min(50, (Math.abs(delta) / max) * 50);

          return (
            <div key={metric.label} className="px-4 py-3">
              {showGroupCaption ? (
                <div className="mb-1.5 text-[9px] text-faint">
                  {metric.group === "quote"
                    ? `Change magnitude · quote metrics share one scale${
                        groupMax.quote > 0
                          ? ` · largest Δ ${metric.format(groupMax.quote)}`
                          : ""
                      }`
                    : "Change magnitude · position uses its own scale"}
                </div>
              ) : null}
              <div className="grid gap-1 sm:grid-cols-[minmax(0,1fr)_72px_minmax(0,1fr)_72px] sm:items-baseline sm:gap-3">
                <span className="text-[11.5px] text-muted">{metric.label}</span>
                <span className="mono text-[11px] text-ink sm:text-right">
                  <span className="mr-1 text-[9px] text-faint sm:hidden">PRE</span>
                  {metric.format(metric.pre)}
                </span>
                <span className="mono text-[11px] text-ink">
                  <span className="mr-1 text-[9px] text-faint sm:hidden">{postLabel}</span>
                  {metric.post === null ? "—" : metric.format(metric.post)}
                </span>
                <span
                  className={cn(
                    "mono text-[10px] sm:text-right",
                    delta === null
                      ? "text-faint"
                      : delta === 0
                        ? "text-muted"
                        : postKind === "attempted"
                          ? "text-danger"
                          : "text-ink",
                  )}
                >
                  {delta === null
                    ? "—"
                    : delta === 0
                      ? "no change"
                      : `${delta > 0 ? "+" : "−"}${metric.format(Math.abs(delta))}`}
                </span>
              </div>

              <div className="relative mt-1.5 h-3 border border-line bg-raised" aria-hidden="true">
                <span className="absolute inset-y-0 left-1/2 w-px bg-line-strong" />
                {barWidth > 0 ? (
                  <div
                    className={cn(
                      "absolute inset-y-0",
                      postTone,
                      delta !== null && delta >= 0 ? "left-1/2" : "right-1/2",
                    )}
                    style={{ width: `${barWidth}%` }}
                  />
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      {postKind === "attempted" ? (
        <div className="border-t border-line">
          {refusal ? (
            <div className="border-b border-line border-l-2 border-l-danger bg-danger/[0.04] px-4 py-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="mono text-[10px] font-medium text-danger">
                  Failed constraint · {refusal.name}
                </span>
                {refusal.rule ? (
                  <span className="mono text-[9.5px] text-muted">{refusal.rule}</span>
                ) : null}
              </div>
              <div className="mono mt-1 text-[10.5px] text-ink">
                actual {refusal.actual ?? "—"} · limit {refusal.limit ?? "—"}
              </div>
              <p className="mt-1 text-[10.5px] leading-4 text-muted">{refusal.message}</p>
            </div>
          ) : null}
          {allReturnedPostEqualPre ? (
            <p className="px-4 py-2.5 text-[10.5px] leading-4 text-warning">
              The sandbox returned POST equal to PRE for every compared margin. The rejected
              attempt did not become account state; the full byte and Hawkeye proof is below.
            </p>
          ) : null}
          {finalVerified ? (
            <p className="border-t border-line px-4 py-2.5 text-[10.5px] leading-4 text-accent">
              Final state after rollback: every compared margin equals PRE. This is derived from
              the sandbox state booleans, not from a predicted post-state.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
