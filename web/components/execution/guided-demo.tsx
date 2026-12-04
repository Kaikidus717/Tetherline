import { Check } from "lucide-react";

import type { ExecutionEvidence } from "@/hooks/use-execution";
import type { Preset, SessionInfo } from "@/lib/api";
import { cn } from "@/lib/utils";

export function GuidedDemo({
  session,
  preset,
  simulation,
  execution,
}: {
  session: SessionInfo | null;
  preset: Preset | null;
  simulation: ExecutionEvidence | null;
  execution: ExecutionEvidence | null;
}) {
  const normalCommitted =
    preset === "default" && execution?.mode === "place" && execution.response.accepted;
  const riskRejected =
    preset === "risk_breach" && execution?.mode === "place" && !execution.response.accepted;
  const steps = [
    { label: "Start", done: Boolean(session), active: !session },
    {
      label: "Simulate",
      done: Boolean(simulation),
      active: Boolean(session) && !simulation && !normalCommitted,
    },
    {
      label: "Commit",
      done: Boolean(normalCommitted),
      active: Boolean(simulation) && !normalCommitted && preset === "default",
    },
    {
      label: "Switch",
      done: preset === "risk_breach",
      active: Boolean(normalCommitted) && preset !== "risk_breach",
    },
    {
      label: "Verify rollback",
      done: Boolean(riskRejected),
      active: preset === "risk_breach" && !riskRejected,
    },
  ];
  const current = steps.findIndex((step) => step.active);

  return (
    <nav
      aria-label="Execution progress"
      className="rounded-card border border-line bg-surface px-4 py-3"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-[10px] font-medium uppercase tracking-[0.08em] text-faint">
          Demonstration steps
        </span>
        <span className="mono text-[10px] text-muted">
          {current >= 0 ? `Step ${current + 1} of 5` : "Complete"}
        </span>
      </div>
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-2">
        {steps.map((step, index) => (
          <li
            key={step.label}
            className="flex items-center gap-2"
            aria-current={index === current ? "step" : undefined}
          >
            <span
              className={cn(
                "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-medium",
                step.done
                  ? "border-success bg-success/15 text-success"
                  : index === current
                    ? "border-warning bg-warning/10 text-warning"
                    : "border-line text-faint",
              )}
              aria-hidden="true"
            >
              {step.done ? <Check className="h-3 w-3" /> : index + 1}
            </span>
            <span
              className={cn(
                "whitespace-nowrap text-[13px]",
                step.done
                  ? "text-ink"
                  : index === current
                    ? "font-semibold text-ink"
                    : "text-muted",
              )}
            >
              {step.label}
            </span>
            {index < steps.length - 1 ? (
              <span className="mx-1 h-px w-4 bg-line sm:w-6" aria-hidden="true" />
            ) : null}
          </li>
        ))}
      </ol>
    </nav>
  );
}
