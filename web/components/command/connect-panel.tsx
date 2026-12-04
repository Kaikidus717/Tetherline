import Link from "next/link";

import { Button } from "@/components/ui/button";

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
    <section className="panel flex h-full flex-col" aria-labelledby="start-heading">
      <div className="panel-header">
        <h2 id="start-heading" className="panel-title">
          Start a session
        </h2>
        <span className="text-[12px] font-medium text-warning">Local simulation</span>
      </div>
      <div className="flex flex-1 flex-col justify-center px-6 py-10 text-center">
        <p className="text-[16px] font-semibold text-ink">No active session</p>
        <p className="mx-auto mt-2 max-w-[46ch] text-[14px] leading-6 text-muted">
          Open one local sandbox, delegate authority to the agent, and read its mandate, margin and
          position back from the chain simulation.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Button variant="primary" size="lg" onClick={onStart} loading={pending} disabled={disabled}>
            Start simulation
          </Button>
          <Button asChild variant="ghost" size="lg">
            <Link href="/execution">Open Execute</Link>
          </Button>
        </div>
        <p className="mt-4 text-[12px] leading-5 text-faint">
          No live venue, keys or funds. A start request fails if the sandbox is offline; no local
          mock session is substituted.
        </p>
      </div>
    </section>
  );
}
