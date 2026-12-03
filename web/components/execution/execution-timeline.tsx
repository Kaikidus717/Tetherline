import { shortRef } from "@/lib/format";
import type { ExecutionEvidence } from "@/hooks/use-execution";
import { cn } from "@/lib/utils";

export function ExecutionTimeline({ evidence }: { evidence: ExecutionEvidence }) {
  const { response, mode } = evidence;
  const accepted = response.accepted;
  const isSimulation = mode === "simulate";
  const signature = response.execution.signature;

  const steps = [
    {
      label: "Sandbox response received",
      detail: `${response.execution.outcome} · ${accepted ? "accepted" : "refused"}`,
      dot: accepted ? "bg-accent" : "bg-danger",
    },
    {
      label: "Program execution observed",
      detail: signature
        ? `signature ${shortRef(signature, 8, 6)}${response.execution.computeUnits ? ` · ${response.execution.computeUnits} CU` : ""}`
        : "No signature returned",
      dot: "bg-muted",
    },
    {
      label: "State evidence returned",
      detail: isSimulation
        ? "PRE margin plus read-only preview snapshots"
        : "PRE and actual POST margin snapshots",
      dot: "bg-muted",
    },
    {
      label: isSimulation
        ? "Finality · preview only"
        : accepted
          ? "Finality · committed"
          : "Finality · rejected and state compared",
      detail: isSimulation
        ? "No account state was committed."
        : accepted
          ? "The local LiteSVM committed the order."
          : "The transaction returned an error; before/after evidence is shown.",
      dot: isSimulation ? "bg-warning" : accepted ? "bg-accent" : "bg-danger",
    },
  ];

  return (
    <section className="border border-line bg-raised/40">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2">
        <h3 className="text-[11px] font-medium text-ink">Evidence timeline</h3>
        <span className="text-[10px] text-faint">Final outcome + state reads</span>
      </div>
      <ol className="px-4 py-3">
        {steps.map((step, index) => (
          <li key={step.label} className="relative flex gap-3 pb-3 last:pb-0">
            {index < steps.length - 1 ? (
              <span className="absolute left-[3px] top-3 h-full w-px bg-line" aria-hidden="true" />
            ) : null}
            <span
              className={cn("relative z-10 mt-1 h-[7px] w-[7px] shrink-0", step.dot)}
              aria-hidden="true"
            />
            <span className="min-w-0">
              <span className="block text-[11px] text-ink">{step.label}</span>
              <span className="mono mt-0.5 block break-all text-[10px] text-muted">
                {step.detail}
              </span>
            </span>
          </li>
        ))}
      </ol>
      <p className="border-t border-line px-4 py-2 text-[10px] leading-4 text-faint">
        The sandbox returns the final outcome and before/after state; it does not stream
        individual CPI stages. These are evidence checkpoints, not invented backend events.
      </p>
    </section>
  );
}
