"use client";

import type { MarginResponse, SessionInfo } from "@/lib/api";
import { formatClock, formatQuoteLots } from "@/lib/format";
import { useObservationStore } from "@/lib/stores/observation-store";

import { MarginChart } from "./margin-chart";
import { MarginRelationships } from "./margin-relationships";
import { MarginSparse } from "./margin-sparse";

export function MarginPanel({
  session,
  margin,
}: {
  session: SessionInfo | null;
  margin: MarginResponse | undefined;
}) {
  const observations = useObservationStore((state) => state.observations);
  const decimals = session?.market.quoteDecimals ?? 0;
  const current = margin?.margin;
  const first = observations[0];
  const last = observations[observations.length - 1];
  const spanSeconds =
    first && last ? Math.max(0, Math.round((last.timestamp - first.timestamp) / 1000)) : 0;
  const spanLabel = spanSeconds < 1 ? "<1s" : `${spanSeconds}s`;

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-2.5">
        <p className="max-w-[62ch] text-[10.5px] leading-4 text-faint">
          Successive genuine <span className="mono">/margin</span> reads in this browser
          session. Session-local observations, not historical account performance.
        </p>
        <span className="mono text-[10px] text-faint">
          {observations.length} read{observations.length === 1 ? "" : "s"}
          {observations.length > 1 ? ` · ${spanLabel} span` : ""}
        </span>
      </div>

      {observations.length === 0 ? (
        <p className="px-4 py-6 text-[12px] leading-5 text-muted">
          {session
            ? "Collecting observations. A snapshot appears after the first genuine margin read."
            : "Start a session to collect session-local margin observations."}
        </p>
      ) : observations.length <= 3 ? (
        <MarginSparse observations={observations} decimals={decimals} />
      ) : (
        <MarginChart observations={observations} decimals={decimals} />
      )}

      {observations.length > 0 ? (
        <details className="border-t border-line px-4 py-2">
          <summary className="cursor-pointer text-[10.5px] text-muted hover:text-ink">
            Exact observation data
          </summary>
          <div className="mt-2 max-h-44 overflow-auto">
            <table className="ledger-table">
              <caption className="sr-only">
                Session-local margin observations from genuine sandbox reads
              </caption>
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
                    <td className="mono text-right">
                      {formatQuoteLots(observation.collateral, decimals)}
                    </td>
                    <td className="mono text-right">
                      {formatQuoteLots(observation.free, decimals)}
                    </td>
                    <td className="mono text-right">
                      {formatQuoteLots(observation.initial, decimals)}
                    </td>
                    <td className="mono text-right">
                      {formatQuoteLots(observation.maintenance, decimals)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      ) : null}

      {current ? (
        <MarginRelationships margin={current} decimals={decimals} />
      ) : (
        <p className="border-t border-line px-4 py-3 text-[11px] leading-5 text-muted">
          Current margin reading unavailable. No relationship or utilization is inferred.
        </p>
      )}
    </div>
  );
}
