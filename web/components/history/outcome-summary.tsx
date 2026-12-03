import type { ExecutionRecord } from "@/lib/stores/history-store";
import { cn } from "@/lib/utils";

function rollbackVerified(record: ExecutionRecord): boolean {
  const state = record.response.state;
  return (
    record.outcome === "rejected" &&
    state.traderBytesUnchanged &&
    state.mandateBytesUnchanged &&
    state.positionUnchanged &&
    state.marginUnchanged &&
    state.mandateCountersUnchanged &&
    state.ordersUsedBefore === state.ordersUsedAfter &&
    state.lastOrderSlotBefore === state.lastOrderSlotAfter
  );
}

export function OutcomeSummary({ records }: { records: ExecutionRecord[] }) {
  const counts = {
    simulated: records.filter((record) => record.outcome === "simulated").length,
    executed: records.filter((record) => record.outcome === "executed").length,
    rejected: records.filter((record) => record.outcome === "rejected").length,
  };
  const verified = records.filter(rollbackVerified).length;
  const total = records.length;

  const segments = [
    { key: "executed", label: "Executed", count: counts.executed, color: "bg-accent" },
    { key: "simulated", label: "Simulated", count: counts.simulated, color: "bg-warning" },
    { key: "rejected", label: "Rejected", count: counts.rejected, color: "bg-danger" },
  ] as const;

  return (
    <section className="panel" aria-labelledby="outcome-summary-heading">
      <div className="panel-header">
        <h2 id="outcome-summary-heading" className="panel-title">
          Session outcome composition
        </h2>
        <span className="text-[10px] text-faint">Actual records in this browser tab</span>
      </div>

      <div className="px-4 py-3">
        {total === 0 ? (
          <p className="text-[12px] leading-5 text-muted">
            No execution records yet. The chart appears only after the sandbox returns an actual
            simulation or execution response.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="text-[10px] text-faint">Total records</div>
                <div className="mono mt-0.5 text-[28px] leading-none text-ink">{total}</div>
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-1">
                {segments.map((segment) => (
                  <div key={segment.key}>
                    <div className="flex items-center gap-1.5 text-[10px] text-muted">
                      <span className={cn("h-1.5 w-1.5", segment.color)} aria-hidden="true" />
                      {segment.label}
                    </div>
                    <div className="mono mt-0.5 text-[15px] text-ink">{segment.count}</div>
                  </div>
                ))}
                <div>
                  <div className="text-[10px] text-muted">Rollback verified</div>
                  <div className="mono mt-0.5 text-[15px] text-accent">{verified}</div>
                </div>
              </div>
            </div>

            <div
              className="mt-3 flex h-2 overflow-hidden border border-line bg-raised"
              role="img"
              aria-label={`Outcome composition: ${counts.executed} executed, ${counts.simulated} simulated, ${counts.rejected} rejected`}
            >
              {segments.map((segment) =>
                segment.count > 0 ? (
                  <div
                    key={segment.key}
                    className={cn("h-full", segment.color)}
                    style={{ width: `${(segment.count / total) * 100}%` }}
                  />
                ) : null,
              )}
            </div>
            <p className="mt-2 text-[10px] leading-4 text-faint">
              Rollback verified is a subset of rejected records: the sandbox reported every
              before/after comparison unchanged. It is not a separate outcome.
            </p>
          </>
        )}
      </div>
    </section>
  );
}
