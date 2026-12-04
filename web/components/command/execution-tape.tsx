"use client";

import Link from "next/link";

import { OutcomeBadge } from "@/components/shared/outcome-badge";
import { Timestamp } from "@/components/shared/timestamp";
import { formatInteger, shortRef } from "@/lib/format";
import { useHistoryStore } from "@/lib/stores/history-store";

export function ExecutionTape() {
  const records = useHistoryStore((state) => state.records).slice(0, 6);

  if (records.length === 0) {
    return (
      <div className="px-4 py-7">
        <p className="text-[12px] leading-5 text-muted">
          No executions in this browser session.{" "}
          <Link href="/execution" className="text-accent hover:text-ink">
            Open the terminal
          </Link>{" "}
          to simulate or commit an order.
        </p>
      </div>
    );
  }

  return (
    <div>
      <ul className="divide-y divide-line lg:hidden">
        {records.map((record) => {
          const signature = record.response.execution.signature;
          return (
            <li key={record.id}>
              <Link
                href={`/history?execution=${record.id}`}
                className="block px-4 py-3 transition-colors hover:bg-elevated/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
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
                </span>
                <span className="mt-1 flex items-baseline justify-between gap-3">
                  <span className="mono text-[10px] text-faint">
                    {signature ? shortRef(signature, 10, 5) : shortRef(record.id, 10, 4)}
                  </span>
                  <span className="text-[10.5px] text-muted">Inspect</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      <div className="hidden overflow-x-auto lg:block">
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
                  <Link
                    href={`/history?execution=${record.id}`}
                    className="hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    {record.response.execution.signature
                      ? shortRef(record.response.execution.signature, 8, 5)
                      : shortRef(record.id, 8, 4)}
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
