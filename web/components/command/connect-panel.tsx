import Link from "next/link";

import { Button } from "@/components/ui/button";

const facts = [
  {
    label: "Ledger",
    value: "One local LiteSVM VM per session; no RPC, keys or funds.",
  },
  {
    label: "Artifacts",
    value: "Phoenix Eternal, Ember, Hawkeye and TETHERLINE loaded from local cache.",
  },
  {
    label: "Authority",
    value: "The owner delegates a guard PDA; the mandate caps size, price and risk.",
  },
  {
    label: "Scenarios",
    value: "Normal and risk-breach presets are fixed when the session is created.",
  },
];

export function ConnectPanel({
  onStart,
  pending,
  disabled,
}: {
  onStart: () => void;
  pending: boolean;
  disabled: boolean;
}) {
  return (
    <section className="panel" aria-labelledby="start-heading">
      <div className="panel-header">
        <h2 id="start-heading" className="panel-title">
          Session control
        </h2>
        <span className="text-[10px] text-warning">Local simulation</span>
      </div>
      <div className="px-4 py-6">
        <p className="text-[14px] font-medium text-ink">No active session.</p>
        <p className="mt-2 max-w-[62ch] text-[12.5px] leading-5 text-muted">
          Start a local LiteSVM session to delegate authority to the fixture agent. The sandbox
          opens one VM with the real Phoenix Eternal, Ember, Hawkeye and TETHERLINE binaries,
          then returns the mandate, margin and position state read from it.
        </p>

        <div className="mt-4 border-y border-line">
          {facts.map((row) => (
            <div
              key={row.label}
              className="grid gap-1 border-b border-line py-2.5 last:border-0 sm:grid-cols-[100px_1fr] sm:gap-3"
            >
              <span className="text-[11px] text-faint">{row.label}</span>
              <span className="text-[11.5px] leading-5 text-ink">{row.value}</span>
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            size="lg"
            onClick={onStart}
            loading={pending}
            disabled={disabled}
          >
            Start sandbox session
          </Button>
          <Button asChild variant="secondary" size="lg">
            <Link href="/execution">Open Execution Terminal</Link>
          </Button>
        </div>
        <p className="mt-3 text-[10.5px] leading-4 text-faint">
          This is not live trading. A start request fails if the sandbox is offline; the
          interface does not substitute a local mock session.
        </p>
      </div>
    </section>
  );
}
