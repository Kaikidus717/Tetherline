"use client";

import { Activity } from "lucide-react";
import { useState } from "react";

import { ProofGrid, proofTilesFromState } from "@/components/charts/proof-grid";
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

type TabKey = "receipt" | "refusal" | "timeline" | "logs";

const tabs: Array<{ key: TabKey; label: string }> = [
  { key: "receipt", label: "Receipt" },
  { key: "refusal", label: "Refusal" },
  { key: "timeline", label: "Timeline" },
  { key: "logs", label: "Logs" },
];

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
  const [tab, setTab] = useState<TabKey>("receipt");
  const result = execution ?? simulation;

  if (!result) {
    return (
      <section className="panel" aria-labelledby="evidence-heading">
        <div className="panel-header">
          <h2 id="evidence-heading" className="panel-title">
            Evidence
          </h2>
        </div>
        {lastError ? (
          <div className="p-4">
            <ErrorState title="Execution request failed" message={lastError.message} />
          </div>
        ) : (
          <EmptyState
            icon={Activity}
            title="No evidence yet"
            description="Simulate or execute an order to see the receipt, refusal payload, timeline and logs."
          />
        )}
      </section>
    );
  }

  const { response, mode } = result;
  const isSimulation = mode === "simulate";

  return (
    <section className="panel" aria-labelledby="evidence-heading">
      <div className="panel-header">
        <div className="flex items-center gap-3">
          <h2 id="evidence-heading" className="panel-title">
            Evidence
          </h2>
          <OutcomeBadge outcome={response.execution.outcome} />
        </div>
        <span className="text-[12px] text-faint">
          {isSimulation ? "Simulated" : "Executed"} in the local sandbox
        </span>
      </div>

      <div className="p-4">
        <h3 className="text-[12px] font-medium text-muted">Rollback proof</h3>
        <div className="mt-2">
          <ProofGrid tiles={proofTilesFromState(response.state)} />
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Evidence views"
        className="flex gap-1 overflow-x-auto border-b border-line px-4"
      >
        {tabs.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            onClick={() => setTab(item.key)}
            className={cn(
              "-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
              tab === item.key
                ? "border-accent font-medium text-ink"
                : "border-transparent text-muted hover:text-ink",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" className="space-y-4 p-4">
        {tab === "receipt" ? (
          <>
            <EvidenceReceipt evidence={result} session={session} position={position} />
            {isSimulation ? (
              <RollbackVerification state={response.state} mode="simulation" />
            ) : response.accepted ? (
              <CommittedTransition state={response.state} position={position} />
            ) : (
              <RollbackVerification state={response.state} mode="place" />
            )}
          </>
        ) : null}

        {tab === "refusal" ? (
          response.refusal ? (
            <RevertReasonPanel response={response} />
          ) : (
            <p className="text-[14px] text-muted">
              No refusal recorded. The sandbox accepted this request.
            </p>
          )
        ) : null}

        {tab === "timeline" ? <ExecutionTimeline evidence={result} /> : null}

        {tab === "logs" ? (
          response.logs.length > 0 ? (
            <pre className="mono max-h-72 overflow-auto rounded-md border border-line bg-raised/50 p-3 text-[12px] leading-5 text-muted">
              {response.logs.join("\n")}
            </pre>
          ) : (
            <p className="text-[14px] text-muted">No program logs returned.</p>
          )
        ) : null}
      </div>
    </section>
  );
}
