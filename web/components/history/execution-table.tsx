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
    <>
      <ul className="divide-y divide-line lg:hidden">
        {records.map((record) => {
          const signature = record.response.execution.signature;
          const selected = selectedId === record.id;
          return (
            <li key={record.id}>
              <button
                type="button"
                onClick={() => onSelect(record.id)}
                aria-pressed={selected}
                className={cn(
                  "w-full px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent",
                  selected ? "bg-elevated/45" : "hover:bg-elevated/25",
                )}
              >
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <Timestamp milliseconds={record.timestamp} />
                  <OutcomeBadge outcome={record.outcome} />
                </span>
                <span className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[11px]">
                  <span className="text-muted">
                    {record.mode === "place" ? "Commit" : "Simulate"}
                  </span>
                  <span className="mono text-ink">{record.symbol}</span>
                  <span className="text-ink">
                    {record.request.side === "bid" ? "Buy" : "Sell"}{" "}
                    {formatInteger(record.request.numBaseLots)} lots
                  </span>
                  <span className="mono text-[10.5px] text-muted">
                    @ {record.request.priceInTicks}
                  </span>
                  {record.response.refusal ? (
                    <span className="text-[10.5px] text-danger">
                      {record.response.refusal.rule ?? record.response.refusal.name}
                    </span>
                  ) : null}
                </span>
                <span className="mt-1 flex items-baseline justify-between gap-3">
                  <span className="mono text-[10px] text-faint">
                    {signature ? shortRef(signature, 10, 5) : shortRef(record.id, 10, 4)}
                  </span>
                  <span className={selected ? "text-[10.5px] text-ink" : "text-[10.5px] text-muted"}>
                    {selected ? "Selected" : "Inspect"}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="hidden overflow-x-auto lg:block">
        <table className="ledger-table min-w-[980px]">
          <thead>
            <tr>
              <th>Time</th>
              <th className="text-right">Detail</th>
              <th>Outcome</th>
              <th>Mode</th>
              <th>Market</th>
              <th>Side</th>
              <th className="text-right">Qty</th>
              <th className="text-right">Price</th>
              <th>Decoded reason</th>
              <th>Signature / reference</th>
            </tr>
          </thead>
          <tbody>
            {records.map((record) => {
              const signature = record.response.execution.signature;
              const selected = selectedId === record.id;
              return (
                <tr key={record.id} className={cn(selected && "bg-elevated/45")}>
                  <td>
                    <Timestamp milliseconds={record.timestamp} />
                  </td>
                  <td className="text-right">
                    <button
                      type="button"
                      onClick={() => onSelect(record.id)}
                      aria-pressed={selected}
                      className={cn(
                        "inline-flex min-h-[32px] items-center rounded-[2px] border px-2.5 text-[10.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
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
                  <td className="mono text-right text-ink">{record.request.priceInTicks}</td>
                  <td className="mono text-[10.5px] text-danger">
                    {record.response.refusal?.rule ?? record.response.refusal?.name ?? "—"}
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
    </>
  );
}
