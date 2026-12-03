"use client";

import Link from "next/link";

import { OutcomeBadge } from "@/components/shared/outcome-badge";
import { Timestamp } from "@/components/shared/timestamp";
import { formatInteger, shortRef } from "@/lib/format";
import { useHistoryStore } from "@/lib/stores/history-store";

export function ExecutionTape() {
  const records = useHistoryStore((state) => state.records).slice(0, 6);

  return (
    <div>
      {records.length === 0 ? (
        <div className="px-4 py-7">
          <p className="text-[12px] leading-5 text-muted">
            No executions in this browser session.{" "}
            <Link href="/execution" className="text-accent hover:text-ink">
              Open the terminal
            </Link>{" "}
            to simulate or commit an order.
          </p>
        </div>
      ) : (
        <>
          <p className="px-4 pt-2 text-[10px] text-faint sm:hidden">
            Scroll horizontally for all columns.
          </p>
          <div className="overflow-x-auto">
            <table className="ledger-table min-w-[680px]">
            <thead>
              <tr>
                <th>Time</th>
                <th>Market</th>
                <th>Side</th>
                <th className="text-right">Qty</th>
                <th>Mode</th>
                <th>Outcome</th>
                <th className="text-right">Reference</th>
              </tr>
            </thead>
            <tbody>
              {records.map((record) => (
                <tr key={record.id}>
                  <td>
                    <Timestamp milliseconds={record.timestamp} showDate={false} />
                  </td>
                  <td className="mono text-ink">{record.symbol}</td>
                  <td className="text-ink">{record.request.side === "bid" ? "Buy" : "Sell"}</td>
                  <td className="mono text-right text-ink">
                    {formatInteger(record.request.numBaseLots)}
                  </td>
                  <td className="text-[11px] text-muted">
                    {record.mode === "place" ? "Commit" : "Simulate"}
                  </td>
                  <td>
                    <OutcomeBadge outcome={record.outcome} />
                  </td>
                  <td className="mono text-right text-[10px] text-faint">
                    {record.response.execution.signature
                      ? shortRef(record.response.execution.signature, 8, 5)
                      : shortRef(record.id, 8, 4)}
                  </td>
                </tr>
              ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
