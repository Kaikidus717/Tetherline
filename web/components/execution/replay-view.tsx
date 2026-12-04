import { ProofGrid, proofTilesFromState } from "@/components/charts/proof-grid";
import { RollbackVerification } from "@/components/execution/rollback-verification";
import { ScenarioResults } from "@/components/execution/scenario-results";
import { CodeValue } from "@/components/shared/code-value";
import { OutcomeBadge } from "@/components/shared/outcome-badge";
import { PageHeader } from "@/components/shared/page-header";
import { formatInteger } from "@/lib/format";
import { REPLAY_COMMIT, REPLAY_LABEL, replaySnapshot } from "@/lib/replay";

import { ExecutionModeToggle } from "./mode-toggle";

function capturedLabel(): string {
  const value = replaySnapshot.capturedAt;
  return `${value.slice(0, 10)} ${value.slice(11, 19)} UTC`;
}

export function ReplayView() {
  const compliant = replaySnapshot.compliant;
  const breach = replaySnapshot.breach;
  const logs = breach.logs ?? [];
  const excerpt = logs
    .map((line, index) => ({ line, index }))
    .filter(({ line }) =>
      /Phoenix Eternal: Place Market Order|Successfully added position|TETHERLINE_MAINTENANCE_CAP|0x178b/.test(
        line,
      ),
    );

  return (
    <div className="space-y-4">
      <PageHeader
        title="Execute"
        subtitle="Recorded replay of a real LiteSVM run. This view makes no live sandbox calls."
        actions={<ExecutionModeToggle mode="replay" />}
      />

      <div className="flex items-start gap-2.5 border border-warning/40 border-l-2 border-l-warning bg-warning/[0.05] px-3 py-2.5">
        <div className="min-w-0">
          <p className="text-[12px] font-semibold text-warning">{REPLAY_LABEL}</p>
          <p className="mt-1 text-[11px] leading-5 text-muted">
            Captured {capturedLabel()} from {replaySnapshot.source}. Commit{" "}
            <span className="mono text-ink">{REPLAY_COMMIT}</span>. {replaySnapshot.note}
          </p>
        </div>
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-2">
        <section className="panel" aria-labelledby="replay-compliant-heading">
          <div className="panel-header">
            <div className="flex items-center gap-2">
              <h2 id="replay-compliant-heading" className="panel-title">
                Compliant order
              </h2>
              <OutcomeBadge outcome={compliant.execution.outcome} />
            </div>
            <span className="text-[11px] text-faint">Recorded commit</span>
          </div>
          <div className="space-y-3 p-4">
            <dl className="grid grid-cols-2 gap-2 text-[11px]">
              <div>
                <dt className="text-faint">Order</dt>
                <dd className="mono mt-0.5 text-ink">
                  Buy {formatInteger(compliant.order.numBaseLots)} @{" "}
                  {formatInteger(compliant.order.priceInTicks)}
                </dd>
              </div>
              <div>
                <dt className="text-faint">Orders used</dt>
                <dd className="mono mt-0.5 text-ink">
                  {compliant.state.ordersUsedBefore} → {compliant.state.ordersUsedAfter}
                </dd>
              </div>
              <div className="col-span-2 min-w-0">
                <dt className="text-faint">Signature</dt>
                <dd className="mt-0.5">
                  <CodeValue
                    value={compliant.execution.signature ?? "—"}
                    label="Copy recorded signature"
                  />
                </dd>
              </div>
            </dl>
            <ProofGrid tiles={proofTilesFromState(compliant.state)} />
          </div>
        </section>

        <section className="panel" aria-labelledby="replay-breach-heading">
          <div className="panel-header">
            <div className="flex items-center gap-2">
              <h2 id="replay-breach-heading" className="panel-title">
                Risk-breach order
              </h2>
              <OutcomeBadge outcome={breach.execution.outcome} />
            </div>
            <span className="text-[11px] text-faint">Recorded rollback</span>
          </div>
          <div className="space-y-3 p-4">
            <p className="text-[11.5px] leading-5 text-muted">
              Refused by{" "}
              <span className="mono text-danger">{breach.refusal?.rule ?? breach.refusal?.name}</span>
              {breach.refusal?.actual && breach.refusal?.limit
                ? ` · actual ${breach.refusal.actual} / limit ${breach.refusal.limit}`
                : null}
              . The ordered logs below show the Phoenix fill before the refusal.
            </p>
            <RollbackVerification state={breach.state} mode="place" />
          </div>
        </section>
      </div>

      <section className="panel" aria-labelledby="replay-logs-heading">
        <div className="panel-header">
          <h2 id="replay-logs-heading" className="panel-title">
            Transaction log order
          </h2>
          <span className="text-[11px] text-faint">CPI before the maintenance cap</span>
        </div>
        <pre className="mono max-h-64 overflow-auto px-4 py-3 text-[10.5px] leading-5 text-muted">
          {excerpt.map(({ line, index }) => `${String(index).padStart(3, "0")} ${line}`).join("\n")}
        </pre>
      </section>

      <ScenarioResults
        label="Recorded 20-scenario board"
        expectedPass={10}
        expectedRefuse={10}
        rows={replaySnapshot.scenarios.map((scenario, index) => ({
          id: `replay-${index + 1}`,
          side: scenario.side,
          numBaseLots: scenario.numBaseLots,
          priceInTicks: scenario.priceInTicks,
          expected: scenario.expected,
          actual: scenario.actual,
          rule: scenario.refusal?.rule ?? null,
        }))}
      />
    </div>
  );
}
