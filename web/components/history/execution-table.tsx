import { OutcomeBadge } from "@/components/shared/outcome-badge";
import { Timestamp } from "@/components/shared/timestamp";
import type { ExecutionRecord } from "@/lib/stores/history-store";
import { formatInteger, shortRef } from "@/lib/format";
import { cn } from "@/lib/utils";

export function ExecutionTable({
  records,
  selectedId,
  onSelect,
}: {
  records: ExecutionRecord[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="ledger-table min-w-[760px]">
        <thead>
          <tr>
            <th>Time</th>
            <th className="text-right">Detail</th>
            <th>Outcome</th>
            <th>Mode</th>
            <th>Market</th>
            <th>Side</th>
            <th className="text-right">Qty</th>
            <th>Signature / reference</th>
          </tr>
        </thead>
        <tbody>
          {records.map((record) => {
            const signature = record.response.execution.signature;
            const selected = selectedId === record.id;
            return (
              <tr key={record.id} className={cn(selected && "bg-elevated/55")}>
                <td>
                  <Timestamp milliseconds={record.timestamp} />
                </td>
                <td className="text-right">
                  <button
                    type="button"
                    onClick={() => onSelect(record.id)}
                    aria-pressed={selected}
                    className={cn(
                      "inline-flex min-h-[44px] items-center rounded-[2px] border px-2.5 text-[10.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-[32px]",
                      selected
                        ? "border-line-strong bg-elevated text-ink"
                        : "border-transparent text-muted hover:border-line hover:text-ink",
                    )}
                  >
                    {selected ? "Selected" : "Inspect"}
                  </button>
                </td>
                <td>
                  <OutcomeBadge outcome={record.outcome} />
                </td>
                <td className="text-[11px] text-muted">
                  {record.mode === "place" ? "Commit" : "Simulate"}
                </td>
                <td className="mono text-ink">{record.symbol}</td>
                <td className="text-ink">{record.request.side === "bid" ? "Buy" : "Sell"}</td>
                <td className="mono text-right text-ink">
                  {formatInteger(record.request.numBaseLots)}
                </td>
                <td className="mono text-[10px] text-faint">
                  {signature ? shortRef(signature, 10, 6) : shortRef(record.id, 10, 5)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
