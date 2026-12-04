import type { ExecutionEvidence } from "@/hooks/use-execution";
import type { Preset, SessionInfo } from "@/lib/api";
import { cn } from "@/lib/utils";

export function GuidedDemo({
  session,
  preset,
  simulation,
  execution,
  showHeader = true,
}: {
  session: SessionInfo | null;
  preset: Preset | null;
  simulation: ExecutionEvidence | null;
  execution: ExecutionEvidence | null;
  showHeader?: boolean;
}) {
  const normalCommitted =
    preset === "default" && execution?.mode === "place" && execution.response.accepted;
  const riskRejected =
    preset === "risk_breach" && execution?.mode === "place" && !execution.response.accepted;
  const steps = [
    { label: "Start session", done: Boolean(session), active: !session },
    {
      label: "Simulate order",
      done: Boolean(simulation),
      active: Boolean(session) && !simulation && !normalCommitted,
    },
    {
      label: "Commit fill",
      done: Boolean(normalCommitted),
      active: Boolean(simulation) && !normalCommitted && preset === "default",
    },
    {
      label: "Switch risk",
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
    <section aria-label="Guided demonstration" className="border border-line bg-surface">
      {showHeader ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2">
          <h2 className="text-[11.5px] font-semibold text-ink">Guided demonstration</h2>
          <span className="text-[10px] text-faint">
            Real API calls only · no local result is simulated
          </span>
        </div>
      ) : null}
      <ol className="grid sm:grid-cols-5 sm:divide-x sm:divide-line">
        {steps.map((step, index) => (
          <li
            key={step.label}
            className={cn(
              "flex items-baseline gap-2 border-b border-line px-3 py-2 last:border-0 sm:flex-col sm:items-start sm:gap-0.5 sm:border-b-0",
              step.done && "bg-elevated/25",
            )}
          >
            <span
              className={cn(
                "mono text-[9px]",
                step.done ? "text-accent" : index === current ? "text-warning" : "text-faint",
              )}
            >
              0{index + 1}
            </span>
            <span className="text-[10.5px] text-ink">{step.label}</span>
            <span className="ml-auto text-[9px] text-faint sm:ml-0">
              {step.done ? "complete" : index === current ? "current" : "pending"}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
