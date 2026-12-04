const steps = [
  { title: "Agent order", detail: "Signed request" },
  { title: "Mandate checks", detail: "Caps, floors, flags" },
  { title: "Phoenix fill", detail: "Local CPI" },
  { title: "Margin check", detail: "Post-trade reading" },
  { title: "Commit or revert", detail: "Atomic" },
];

/** C5: static explanation of the enforcement path. Never rendered as a live trace. */
export function EnforcementDiagram() {
  return (
    <section className="panel" aria-labelledby="how-heading">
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
    </section>
  );
}
