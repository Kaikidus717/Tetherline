"use client";

import { Activity } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { OutcomeBadge } from "@/components/shared/outcome-badge";
import type { ExecutionEvidence } from "@/hooks/use-execution";
import type { ApiError, PositionResponse, SessionInfo } from "@/lib/api";
import { cn } from "@/lib/utils";

import { CommittedTransition } from "./committed-transition";
import { EvidenceReceipt } from "./evidence-receipt";
import { ExecutionTimeline } from "./execution-timeline";
import { RevertReasonPanel } from "./revert-reason";
import { RollbackVerification } from "./rollback-verification";

function stateIsUnchanged(state: {
  traderBytesUnchanged: boolean;
  mandateBytesUnchanged: boolean;
  positionUnchanged: boolean;
  marginUnchanged: boolean;
  mandateCountersUnchanged: boolean;
  ordersUsedBefore: string;
  ordersUsedAfter: string;
  lastOrderSlotBefore: string;
  lastOrderSlotAfter: string;
}): boolean {
  return (
    state.traderBytesUnchanged &&
    state.mandateBytesUnchanged &&
    state.positionUnchanged &&
    state.marginUnchanged &&
    state.mandateCountersUnchanged &&
    state.ordersUsedBefore === state.ordersUsedAfter &&
    state.lastOrderSlotBefore === state.lastOrderSlotAfter
  );
}

export function ExecutionEvidencePanel({
  session,
  simulation,
  execution,
  lastError,
  position,
}: {
  session: SessionInfo | null;
  simulation: ExecutionEvidence | null;
  execution: ExecutionEvidence | null;
  lastError: ApiError | null;
  position: PositionResponse | undefined;
}) {
  const result = execution ?? simulation;

  if (!result) {
    return (
      <section className="panel" aria-labelledby="evidence-heading">
        <div className="panel-header">
          <h2 id="evidence-heading" className="panel-title">
            Execution evidence
          </h2>
        </div>
        {lastError ? (
          <div className="p-4">
            <ErrorState title="Execution request failed" message={lastError.message} />
          </div>
        ) : (
          <EmptyState
            icon={Activity}
            title="No execution evidence yet"
            description="Simulate or execute an order to see the actual PRE/POST margin, refusal payload and rollback proof."
          />
        )}
      </section>
    );
  }

  const { response, mode } = result;
  const isSimulation = mode === "simulate";
  const accepted = response.accepted;
  const unchanged = stateIsUnchanged(response.state);
  const title = isSimulation
    ? accepted
      ? "Simulation complete — not committed"
      : unchanged
        ? "Simulation rejected — no state changed"
        : "Simulation changed state"
    : accepted
      ? "Execution committed"
      : unchanged
        ? "Execution rejected — atomic rollback verified"
        : "Execution rejected — rollback incomplete";

  return (
    <section className="panel" aria-labelledby="evidence-heading">
      <div className="panel-header">
        <h2 id="evidence-heading" className="panel-title">
          Execution evidence
        </h2>
        <div className="flex items-center gap-2">
          <OutcomeBadge outcome={response.execution.outcome} />
          <span className="marker text-faint">Local LiteSVM</span>
        </div>
      </div>

      <div className="space-y-4 p-4">
        <div
          className={cn(
            "flex flex-wrap items-start justify-between gap-3 border border-l-2 p-3",
            isSimulation
              ? "border-warning/30 border-l-warning bg-warning/[0.04]"
              : accepted || unchanged
                ? "border-accent/30 border-l-accent bg-accent/[0.04]"
                : "border-danger/30 border-l-danger bg-danger/[0.04]",
          )}
        >
          <div>
            <div className="text-[14px] font-semibold text-ink">{title}</div>
            <div className="mt-1 text-[11px] leading-5 text-muted">
              {isSimulation
                ? "This was a read-only preview. No session state was committed."
                : accepted
                  ? "The local LiteSVM committed this transaction. No live Phoenix order was sent."
                  : "The sandbox returned a business rejection. The state proof below comes from actual before/after reads."}
            </div>
          </div>
          <span
            className={cn(
              "mono text-[9.5px] uppercase tracking-[0.08em]",
              isSimulation
                ? "text-warning"
                : accepted || unchanged
                  ? "text-accent"
                  : "text-danger",
            )}
          >
            {isSimulation ? "simulated" : accepted ? "executed" : "rejected"}
          </span>
        </div>

        <EvidenceReceipt evidence={result} session={session} position={position} />

        {isSimulation ? (
          <RollbackVerification state={response.state} mode="simulation" />
        ) : accepted ? (
          <CommittedTransition state={response.state} position={position} />
        ) : (
          <RollbackVerification state={response.state} mode="place" />
        )}

        <ExecutionTimeline evidence={result} />

        {response.refusal ? <RevertReasonPanel response={response} /> : null}

        {!response.refusal ? (
          <details className="border border-line bg-raised/40">
            <summary className="cursor-pointer px-4 py-2 text-[10px] text-muted hover:text-ink">
              Raw program logs · {response.logs.length} lines
            </summary>
            <pre className="mono max-h-72 overflow-auto border-t border-line p-3 text-[10px] leading-4 text-muted">
              {response.logs.join("\n")}
            </pre>
          </details>
        ) : null}
      </div>
    </section>
  );
}
