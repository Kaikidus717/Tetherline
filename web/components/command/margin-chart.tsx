"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { MarginObservation } from "@/lib/stores/observation-store";
import { formatClock, formatQuoteLots } from "@/lib/format";
import { safeChartNumber } from "@/lib/exact";

const series = [
  { key: "collateral", label: "Collateral", color: "#6ea8fe" },
  { key: "free", label: "Free collateral", color: "#4cc38a" },
  { key: "initial", label: "Initial margin", color: "#b3bac6" },
  { key: "maintenance", label: "Maintenance margin", color: "#e5a83b" },
] as const;

type SeriesKey = (typeof series)[number]["key"];
type ChartRow = {
  time: string;
  raw: Record<SeriesKey, string>;
} & Record<SeriesKey, number>;
type TooltipPayload = { payload?: ChartRow };

function ExactTooltip({
  active,
  payload,
  decimals,
  shown,
}: {
  active?: boolean;
  payload?: readonly TooltipPayload[];
  decimals: number;
  shown: readonly { key: SeriesKey; label: string }[];
}) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  return (
    <div className="border border-line-strong bg-raised px-2.5 py-2 text-[10.5px]">
      <div className="mono text-faint">{row.time}</div>
      <div className="mt-1 space-y-0.5">
        {shown.map((item) => (
          <div key={item.key} className="flex items-center justify-between gap-4">
            <span className="text-muted">{item.label}</span>
            <span className="mono text-ink">
              {formatQuoteLots(row.raw[item.key], decimals)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function MarginChart({
  observations,
  decimals,
}: {
  observations: MarginObservation[];
  decimals: number;
}) {
  const safeRows = observations.map((observation) => {
    const values = Object.fromEntries(
      series.map((item) => [item.key, safeChartNumber(observation[item.key], decimals)]),
    ) as Record<SeriesKey, number | null>;
    if (series.some((item) => values[item.key] === null)) return null;
    return {
      time: formatClock(observation.timestamp),
      raw: {
        collateral: observation.collateral,
        free: observation.free,
        initial: observation.initial,
        maintenance: observation.maintenance,
      },
      ...(values as Record<SeriesKey, number>),
    } satisfies ChartRow;
  });

  if (safeRows.some((row) => row === null)) {
    return (
      <div className="px-4 py-5 text-[11px] leading-5 text-muted">
        Chart omitted: one or more values exceed the safe integer range for chart geometry.
        The exact source values remain in the observation table below.
      </div>
    );
  }

  const rows = safeRows as ChartRow[];
  const first = observations[0];
  const last = observations[observations.length - 1];
  const changed = series.some((item) => first[item.key] !== last[item.key]);

  if (!changed) {
    return (
      <div className="px-4 py-5">
        <p className="text-[11px] leading-5 text-muted">
          No measured change across {observations.length} reads. A flat line would add no
          information, so the latest snapshot is shown instead.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
          {series.map((item) => (
            <div key={item.key}>
              <div className="text-[10px] text-faint">{item.label}</div>
              <div className="mono mt-0.5 text-[12px] text-ink">
                {formatQuoteLots(last[item.key], decimals)}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const shown = series.filter(
    (item, index) =>
      !series
        .slice(0, index)
        .some((earlier) =>
          observations.every((observation) => observation[item.key] === observation[earlier.key]),
        ),
  );
  const duplicates = series.filter((item) => !shown.includes(item));

  return (
    <div className="instrument-grid px-3 pb-2 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2 px-2">
        <span className="text-[11px] font-medium text-ink">Quote value over session reads</span>
        <span className="mono text-[10px] text-faint">unit · quote</span>
      </div>
      <div className="h-[180px] w-full" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="rgba(236,238,241,0.07)" vertical={false} />
            <XAxis
              dataKey="time"
              tick={{ fill: "#939bab", fontSize: 12 }}
              axisLine={{ stroke: "rgba(236,238,241,0.14)" }}
              tickLine={false}
              minTickGap={28}
            />
            <YAxis
              tick={{ fill: "#939bab", fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              width={64}
              tickFormatter={(value) =>
                Intl.NumberFormat("en-US", {
                  notation: "compact",
                  maximumFractionDigits: 1,
                }).format(Number(value))
              }
            />
            <RechartsTooltip
              content={({ active, payload }) => (
                <ExactTooltip
                  active={active}
                  payload={payload as readonly TooltipPayload[] | undefined}
                  decimals={decimals}
                  shown={shown}
                />
              )}
              cursor={{ stroke: "rgba(236,238,241,0.18)" }}
            />
            {shown.map((item) => (
              <Line
                key={item.key}
                type="linear"
                dataKey={item.key}
                name={item.label}
                stroke={item.color}
                strokeWidth={1.5}
                dot={{ r: 2, strokeWidth: 0, fill: item.color }}
                activeDot={{ r: 3, strokeWidth: 0 }}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 px-2 pb-2 pt-1">
        {shown.map((item) => (
          <span key={item.key} className="inline-flex items-center gap-1.5 text-[10px] text-muted">
            <span className="h-px w-3" style={{ background: item.color }} aria-hidden="true" />
            {item.label}
          </span>
        ))}
      </div>
      {duplicates.length > 0 ? (
        <p className="border-t border-line px-2 pt-2 text-[10px] leading-4 text-faint">
          {duplicates.map((item) => item.label).join(" and ")} matched another series in every
          observation, so duplicate lines are omitted. The exact values remain in the table.
        </p>
      ) : null}
      <p className="px-2 text-[10px] leading-4 text-faint">
        Lines are drawn only from successive real reads. Hover values are exact source values;
        sparse reads are not interpolated.
      </p>
    </div>
  );
}
