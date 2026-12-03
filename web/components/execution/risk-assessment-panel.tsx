"use client";

import { Info } from "lucide-react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { ExecutionEvidence } from "@/hooks/use-execution";
import type { LimitsResponse, SessionInfo } from "@/lib/api";
import { cn } from "@/lib/utils";

import { AssessmentChecks } from "./assessment-checks";

export function RiskAssessmentPanel({
  session,
  limits,
  simulation,
  execution,
}: {
  session: SessionInfo | null;
  limits: LimitsResponse | undefined;
  simulation: ExecutionEvidence | null;
  execution: ExecutionEvidence | null;
}) {
  if (!session) {
    return (
      <div className="px-4 py-6">
        <h2 className="text-[12.5px] font-semibold text-ink">Risk assessment</h2>
        <p className="mt-2 text-[11.5px] leading-5 text-muted">
          PRE and POST risk values appear after a sandbox session starts.
        </p>
      </div>
    );
  }

  const active = execution ?? simulation;
  const isSimulation = active?.mode === "simulate";
  const resultLabel = !active
    ? "No result"
    : active.response.accepted
      ? isSimulation
        ? "Preview accepted"
        : "Committed"
      : isSimulation
        ? "Preview rejected"
        : "Rejected";

  return (
    <div className="px-4 py-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <h2 className="text-[12.5px] font-semibold text-ink">Risk assessment</h2>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="Risk assessment methodology"
                className="-m-1 inline-flex h-11 w-11 items-center justify-center text-faint transition-colors hover:text-ink sm:h-7 sm:w-7"
              >
                <Info className="h-3.5 w-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent>
              PRE is margin before the request. POST is the sandbox preview or committed result.
              Checks are derived from the API response; risk rules are not re-implemented here.
            </TooltipContent>
          </Tooltip>
        </div>
        <span
          className={cn(
            "mono text-[10px]",
            active?.response.accepted
              ? "text-accent"
              : active
                ? "text-danger"
                : "text-faint",
          )}
        >
          {resultLabel}
        </span>
      </div>

      <p className="mt-2 text-[10.5px] leading-4 text-faint">
        Checks are reported by the sandbox. The state comparison below is the authoritative
        boundary view.
      </p>

      <AssessmentChecks limits={limits} simulation={simulation} execution={execution} />

      {active?.response.refusal ? (
        <div className="mt-3 border border-danger/30 border-l-2 border-l-danger bg-danger/[0.05] p-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="mono text-[10px] font-medium text-danger">
              {active.response.refusal.name}
            </span>
            {active.response.refusal.rule ? (
              <span className="mono text-[9.5px] text-muted">
                {active.response.refusal.rule}
              </span>
            ) : null}
          </div>
          <p className="mt-1.5 text-[11px] leading-5 text-ink">
            {active.response.refusal.message}
          </p>
          <p className="mt-1 text-[10.5px] leading-4 text-muted">
            {active.response.refusal.suggestion}
          </p>
          <p className="mono mt-2 text-[10px] text-muted">
            actual {active.response.refusal.actual ?? "—"} · limit{" "}
            {active.response.refusal.limit ?? "—"}
          </p>
        </div>
      ) : null}
    </div>
  );
}
