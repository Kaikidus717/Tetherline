const steps = [
  { title: "Agent order", detail: "Signed request" },
  { title: "Mandate checks", detail: "Caps, floors, flags" },
  { title: "Phoenix fill", detail: "Local CPI" },
  { title: "Margin check", detail: "Post-trade reading" },
  { title: "Commit or revert", detail: "Atomic" },
];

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

function VerticalSteps() {
  return (
    <ol className="px-6 py-5">
      {steps.map((step, index) => (
        <li key={step.title} className="relative flex gap-3 pb-5 last:pb-0">
          {index < steps.length - 1 ? (
            <span
              className="absolute left-[11px] top-7 h-[calc(100%-1.25rem)] w-px bg-line"
              aria-hidden="true"
            />
          ) : null}
          <span className="relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-[12px] text-faint">
            {index + 1}
          </span>
          <span className="min-w-0 pt-0.5">
            <span className="block text-[13px] font-medium leading-5 text-ink">{step.title}</span>
            <span className="block text-[12px] leading-4 text-faint">{step.detail}</span>
            {index === steps.length - 1 ? <OutcomeChips /> : null}
          </span>
        </li>
      ))}
    </ol>
  );
}

function HorizontalSteps() {
  return (
    <div className="overflow-x-auto px-6 py-5">
      <ol className="flex min-w-[720px] items-stretch">
        {steps.map((step, index) => (
          <li key={step.title} className="flex flex-1 items-center">
            <div className="flex-1 rounded-lg border border-line bg-raised/40 px-3 py-3 text-center">
              <span className="block text-[12px] text-faint">{index + 1}</span>
              <span className="mt-0.5 block text-[13px] font-medium text-ink">{step.title}</span>
              <span className="mt-0.5 block text-[12px] text-faint">{step.detail}</span>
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
        ))}
      </ol>
    </div>
  );
}

/**
 * C5: static explanation of the enforcement path. Never rendered as a live
 * trace. `vertical` suits narrow columns; the default stacks on small screens
 * and spreads horizontally only where the container is wide enough.
 */
export function EnforcementDiagram({
  variant = "responsive",
}: {
  variant?: "responsive" | "vertical";
}) {
  return (
    <section className="panel flex h-full flex-col" aria-labelledby="how-heading">
      <div className="panel-header">
        <div>
          <h2 id="how-heading" className="panel-title">
            How enforcement works
          </h2>
          <p className="mt-0.5 text-[12px] text-faint">
            Static diagram. The sandbox API does not report per-stage traces.
          </p>
        </div>
      </div>
      {variant === "vertical" ? (
        <VerticalSteps />
      ) : (
        <>
          <div className="lg:hidden">
            <VerticalSteps />
          </div>
          <div className="hidden lg:block">
            <HorizontalSteps />
          </div>
        </>
      )}
    </section>
  );
}
