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

import type { MarginResponse, SessionInfo } from "@/lib/api";
import { formatClock } from "@/lib/format";
import { useObservationStore } from "@/lib/stores/observation-store";

import { MarginComposition } from "./margin-composition";

const series = [
  { key: "collateral", label: "Collateral", color: "#4aa3cf" },
  { key: "free", label: "Free collateral", color: "#28d9b0" },
  { key: "initial", label: "Initial margin", color: "#8493a5" },
  { key: "maintenance", label: "Maintenance margin", color: "#ffb547" },
] as const;

const display = (value: number, decimals: number) =>
  value.toLocaleString("en-US", { maximumFractionDigits: decimals });

export function MarginPanel({
  session,
  margin,
}: {
  session: SessionInfo | null;
  margin: MarginResponse | undefined;
}) {
  const observations = useObservationStore((state) => state.observations);
  const decimals = session?.market.quoteDecimals ?? 0;
  const data = observations.map((observation) => ({
    time: formatClock(observation.timestamp),
    collateral: observation.collateral,
    free: observation.free,
    initial: observation.initial,
    maintenance: observation.maintenance,
  }));
  const latest = observations[observations.length - 1];
  const current = margin?.margin;

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-2.5">
        <p className="text-[10.5px] leading-4 text-faint">
          Successive genuine <span className="mono">/margin</span> reads in this browser
          session. Not historical account performance.
        </p>
        <span className="mono text-[10px] text-faint">
          {observations.length} observation{observations.length === 1 ? "" : "s"}
        </span>
      </div>

      {data.length < 2 ? (
        <div className="px-4 py-6">
          <p className="text-[12px] leading-5 text-muted">
            {session
              ? "Collecting observations. The trajectory appears after at least two genuine margin reads."
              : "Start a session to collect session-local margin observations."}
          </p>
          {latest ? (
            <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
              {series.map((item) => (
                <div key={item.key}>
                  <div className="text-[10px] text-faint">{item.label}</div>
                  <div className="mono mt-0.5 text-[12px] text-ink">
                    {display(latest[item.key], decimals)}
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : (
        <div className="instrument-grid px-3 pb-2 pt-4">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2 px-2">
            <span className="text-[11px] font-medium text-ink">
              Quote value over session time
            </span>
            <span className="mono text-[10px] text-faint">unit · quote</span>
          </div>
          <div className="h-[232px] w-full" aria-hidden="true">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 8, right: 16, bottom: 4, left: 0 }}>
                <CartesianGrid stroke="rgba(244,247,250,0.07)" vertical={false} />
                <XAxis
                  dataKey="time"
                  tick={{ fill: "#8493a5", fontSize: 10 }}
                  axisLine={{ stroke: "rgba(244,247,250,0.14)" }}
                  tickLine={false}
                  minTickGap={32}
                />
                <YAxis
                  tick={{ fill: "#8493a5", fontSize: 10 }}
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
                  cursor={{ stroke: "rgba(244,247,250,0.18)" }}
                  contentStyle={{
                    background: "#0d141c",
                    border: "1px solid rgba(244,247,250,0.2)",
                    borderRadius: 2,
                    fontSize: 11,
                    color: "#f4f7fa",
                  }}
                  labelStyle={{ color: "#8493a5", fontSize: 10 }}
                  formatter={(value, name) => [display(Number(value), decimals), String(name)]}
                />
                {series.map((item) => (
                  <Line
                    key={item.key}
                    type="linear"
                    dataKey={item.key}
                    name={item.label}
                    stroke={item.color}
                    strokeWidth={1.5}
                    dot={data.length < 8 ? { r: 2, strokeWidth: 0, fill: item.color } : false}
                    activeDot={{ r: 3, strokeWidth: 0 }}
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 px-2 pb-2">
            {series.map((item) => (
              <span key={item.key} className="inline-flex items-center gap-1.5 text-[10px] text-muted">
                <span className="h-px w-3" style={{ background: item.color }} aria-hidden="true" />
                {item.label}
              </span>
            ))}
          </div>
        </div>
      )}

      <details className="border-t border-line px-4 py-2">
        <summary className="cursor-pointer text-[10.5px] text-muted hover:text-ink">
          Observation data table
        </summary>
        <div className="mt-2 max-h-40 overflow-auto">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>Time</th>
                <th className="text-right">Collateral</th>
                <th className="text-right">Free</th>
                <th className="text-right">Initial</th>
                <th className="text-right">Maintenance</th>
              </tr>
            </thead>
            <tbody>
              {observations.map((observation) => (
                <tr key={observation.timestamp}>
                  <td className="mono text-muted">{formatClock(observation.timestamp)}</td>
                  <td className="mono text-right">{display(observation.collateral, decimals)}</td>
                  <td className="mono text-right">{display(observation.free, decimals)}</td>
                  <td className="mono text-right">{display(observation.initial, decimals)}</td>
                  <td className="mono text-right">
                    {display(observation.maintenance, decimals)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      {current ? <MarginComposition margin={current} decimals={decimals} /> : null}
    </div>
  );
}
