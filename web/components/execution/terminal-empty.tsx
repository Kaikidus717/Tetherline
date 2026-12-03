"use client";

import { Button } from "@/components/ui/button";
import type { Preset } from "@/lib/api";

export function TerminalEmpty({
  preset,
  pending,
  disabled,
  onStart,
}: {
  preset: Preset;
  pending: boolean;
  disabled: boolean;
  onStart: (preset: Preset) => void;
}) {
  const label = preset === "risk_breach" ? "risk breach" : "normal execution";

  return (
    <section className="panel" aria-labelledby="terminal-empty-heading">
      <div className="panel-header">
        <h2 id="terminal-empty-heading" className="panel-title">
          Session control
        </h2>
        <span className="text-[10px] text-warning">Local simulation</span>
      </div>
      <div className="px-4 py-8">
        <p className="text-[14px] font-medium text-ink">No active sandbox session</p>
        <p className="mt-2 max-w-[64ch] text-[12.5px] leading-5 text-muted">
          Start a local LiteSVM session with the real Phoenix, Hawkeye and TETHERLINE binaries.
          The selected scenario is fixed at creation: changing it closes this session and
          creates a new fixture. No result is mocked locally.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            size="lg"
            onClick={() => onStart(preset)}
            loading={pending}
            disabled={disabled}
          >
            Start {label} session
          </Button>
          <Button
            variant="secondary"
            size="lg"
            onClick={() => onStart(preset === "default" ? "risk_breach" : "default")}
            disabled={pending || disabled}
          >
            Start {preset === "default" ? "risk breach" : "normal execution"} session
          </Button>
        </div>

        <div className="mt-5 grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
          <div>
            <div className="text-[10px] text-faint">What is created</div>
            <p className="mt-1 text-[11.5px] leading-5 text-muted">
              One LiteSVM VM, a delegated guard PDA, an owner mandate and a Phoenix BTC-PERP
              fixture. The session lives in sandbox memory only.
            </p>
          </div>
          <div>
            <div className="text-[10px] text-faint">What is not created</div>
            <p className="mt-1 text-[11.5px] leading-5 text-muted">
              No live venue connection, no keys, no funds and no server-persisted execution
              history. The browser never receives a private key.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
