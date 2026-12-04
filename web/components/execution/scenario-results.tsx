import { TriangleAlert } from "lucide-react";

import { cn } from "@/lib/utils";

export interface ScenarioResultRow {
  id: string;
  side: "bid" | "ask";
  numBaseLots: number;
  priceInTicks: string;
  expected: "pass" | "refuse";
  actual: "pass" | "refuse";
  rule?: string | null;
}

function ResultBadge({ value }: { value: "pass" | "refuse" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center border px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.08em]",
        value === "pass"
          ? "border-success/40 text-success"
          : "border-warning/40 text-warning",
      )}
    >
      {value === "pass" ? "Pass" : "Refused"}
    </span>
  );
}

export function ScenarioResults({
  rows,
  expectedPass,
  expectedRefuse,
  label = "Scenario results",
}: {
  rows: ScenarioResultRow[];
  expectedPass: number;
  expectedRefuse: number;
  label?: string;
}) {
  const actualPass = rows.filter((row) => row.actual === "pass").length;
  const actualRefuse = rows.length - actualPass;
  const mismatches = rows.filter((row) => row.expected !== row.actual);

  return (
    <section className="panel min-w-0" aria-label={label}>
      <div className="panel-header">
        <div>
          <h2 className="panel-title">{label}</h2>
          <p className="mt-0.5 text-[10.5px] text-faint">
            10 passing and 10 refused under the Normal mandate
          </p>
        </div>
        <span className="mono text-[11px] text-ink">
          {actualPass}/{actualPass + actualRefuse} pass · {actualRefuse}/{actualPass + actualRefuse}{" "}
          refused
        </span>
      </div>

      {mismatches.length > 0 ? (
        <div
          role="alert"
          className="flex items-start gap-2 border-b border-danger/40 bg-danger/[0.06] px-4 py-2.5 text-[11.5px] leading-5 text-danger"
        >
          <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            {mismatches.length} mismatch{mismatches.length === 1 ? "" : "es"} against the fixture
            expectation. Expected {expectedPass} pass / {expectedRefuse} refused; observed{" "}
            {actualPass} pass / {actualRefuse} refused.
          </span>
        </div>
      ) : null}

      <ul className="divide-y divide-line lg:hidden">
        {rows.map((row) => {
          const mismatch = row.expected !== row.actual;
          return (
            <li key={row.id} className={cn("px-4 py-2.5", mismatch && "bg-danger/[0.06]")}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-ink">
                  {row.side === "bid" ? "Buy" : "Sell"} {row.numBaseLots} @ {row.priceInTicks}
                </span>
                <ResultBadge value={row.actual} />
              </div>
              <div className="mt-1 flex items-center justify-between gap-2 text-[10.5px] text-muted">
                <span>
                  expected <span className="text-ink">{row.expected}</span>
                  {row.rule ? ` · ${row.rule}` : ""}
                </span>
                {mismatch ? <span className="text-danger">mismatch</span> : null}
              </div>
            </li>
          );
        })}
      </ul>

      <div className="hidden overflow-x-auto lg:block">
        <table className="ledger-table min-w-[680px]">
          <thead>
            <tr>
              <th>Side</th>
              <th className="text-right">Size</th>
              <th className="text-right">Price</th>
              <th>Expected</th>
              <th>Actual</th>
              <th>Decoded rule</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const mismatch = row.expected !== row.actual;
              return (
                <tr key={row.id} className={cn(mismatch && "bg-danger/[0.06]")}>
                  <td className="text-ink">{row.side === "bid" ? "Buy" : "Sell"}</td>
                  <td className="mono text-right text-ink">{row.numBaseLots}</td>
                  <td className="mono text-right text-ink">{row.priceInTicks}</td>
                  <td className="text-muted">{row.expected}</td>
                  <td>
                    <ResultBadge value={row.actual} />
                  </td>
                  <td className={cn("mono text-[10.5px]", mismatch ? "text-danger" : "text-muted")}>
                    {row.rule ?? "—"}
                    {mismatch ? " · mismatch" : ""}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
