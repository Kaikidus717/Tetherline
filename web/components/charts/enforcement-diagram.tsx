import type { EnforcementHighlight } from "@/lib/enforcement";
import { cn } from "@/lib/utils";

const steps = [
  { title: "Agent order", detail: "Signed request" },
  { title: "Mandate checks", detail: "Caps, floors, flags" },
  { title: "Phoenix fill", detail: "Local CPI" },
  { title: "Margin check", detail: "Post-trade reading" },
  { title: "Commit or revert", detail: "Atomic" },
];

function HighlightBadge({ highlight }: { highlight: EnforcementHighlight }) {
  return (
    <span
      className={cn(
        "mono mt-1 inline-flex border px-1.5 py-0.5 text-[9.5px] uppercase tracking-[0.08em]",
        highlight.tone === "danger"
          ? "border-danger/50 bg-danger/[0.08] text-danger"
          : "border-success/50 bg-success/[0.08] text-success",
      )}
    >
      {highlight.label}
    </span>
  );
}

function OutcomeChips() {
  return (
    <span className="mt-1.5 flex items-center gap-2">
      <span className="rounded-full border border-success/40 bg-success/[0.08] px-2 py-0.5 text-[12px] font-medium text-success">
        Commit
      </span>
      <span className="rounded-full border border-danger/40 bg-danger/[0.08] px-2 py-0.5 text-[12px] font-medium text-danger">
        Revert
      </span>
    </span>
  );
}

function VerticalSteps({ highlight }: { highlight?: EnforcementHighlight | null }) {
  return (
    <ol className="px-6 py-5">
      {steps.map((step, index) => {
        const active = highlight?.stage === index;
        return (
          <li key={step.title} className="relative flex gap-3 pb-5 last:pb-0">
            {index < steps.length - 1 ? (
              <span
                className="absolute left-[11px] top-7 h-[calc(100%-1.25rem)] w-px bg-line"
                aria-hidden="true"
              />
            ) : null}
            <span
              className={cn(
                "relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border bg-surface text-[12px]",
                active
                  ? highlight?.tone === "danger"
                    ? "border-danger text-danger"
                    : "border-success text-success"
                  : "border-line text-faint",
              )}
            >
              {index + 1}
            </span>
            <span className="min-w-0 pt-0.5" aria-current={active ? "step" : undefined}>
              <span className="block text-[13px] font-medium leading-5 text-ink">{step.title}</span>
              <span className="block text-[12px] leading-4 text-faint">{step.detail}</span>
              {active && highlight ? <HighlightBadge highlight={highlight} /> : null}
              {index === steps.length - 1 ? <OutcomeChips /> : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function HorizontalSteps({ highlight }: { highlight?: EnforcementHighlight | null }) {
  return (
    <div className="overflow-x-auto px-6 py-5">
      <ol className="flex min-w-[720px] items-stretch">
        {steps.map((step, index) => {
          const active = highlight?.stage === index;
          return (
            <li key={step.title} className="flex flex-1 items-center">
              <div
                className={cn(
                  "flex-1 rounded-lg border px-3 py-3 text-center",
                  active
                    ? highlight?.tone === "danger"
                      ? "border-danger/60 bg-danger/[0.05]"
                      : "border-success/60 bg-success/[0.05]"
                    : "border-line bg-raised/40",
                )}
              >
                <span className="block text-[12px] text-faint">{index + 1}</span>
                <span className="mt-0.5 block text-[13px] font-medium text-ink">{step.title}</span>
                <span className="mt-0.5 block text-[12px] text-faint">{step.detail}</span>
                {active && highlight ? <HighlightBadge highlight={highlight} /> : null}
                {index === steps.length - 1 ? (
                  <span className="mt-2 flex items-center justify-center gap-2">
                    <span className="rounded-full border border-success/40 bg-success/[0.08] px-2 py-0.5 text-[12px] font-medium text-success">
                      Commit
                    </span>
                    <span className="rounded-full border border-danger/40 bg-danger/[0.08] px-2 py-0.5 text-[12px] font-medium text-danger">
                      Revert
                    </span>
                  </span>
                ) : null}
              </div>
              {index < steps.length - 1 ? (
                <span className="mx-1.5 h-px w-5 shrink-0 bg-line-strong" aria-hidden="true" />
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/**
 * Order path. The highlighted stage is derived from the decoded sandbox
 * refusal rule (or a committed result); the API does not expose a per-stage
 * trace, and the label says so.
 */
export function EnforcementDiagram({
  variant = "responsive",
  highlight = null,
}: {
  variant?: "responsive" | "vertical";
  highlight?: EnforcementHighlight | null;
}) {
  return (
    <section className="panel flex h-full flex-col" aria-labelledby="order-path-heading">
      <div className="panel-header">
        <div>
          <h2 id="order-path-heading" className="panel-title">
            Order path
          </h2>
          <p className="mt-0.5 text-[12px] text-faint">
            Highlighted from the latest decoded sandbox result. The API does not expose a
            per-stage trace.
          </p>
        </div>
      </div>
      {variant === "vertical" ? (
        <VerticalSteps highlight={highlight} />
      ) : (
        <>
          <div className="lg:hidden">
            <VerticalSteps highlight={highlight} />
          </div>
          <div className="hidden lg:block">
            <HorizontalSteps highlight={highlight} />
          </div>
        </>
      )}
    </section>
  );
}

