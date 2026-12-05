"use client";

import Link from "next/link";
import { Check, Circle, Loader2, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { DemoResult, DemoStep } from "@/hooks/use-demo-run";
import { shortRef } from "@/lib/format";
import { cn } from "@/lib/utils";

function StepIcon({ status }: { status: DemoStep["status"] }) {
  if (status === "done") return <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />;
  if (status === "active")
    return <Loader2 className="h-3.5 w-3.5 animate-spin text-warning" aria-hidden="true" />;
  if (status === "error") return <X className="h-3.5 w-3.5 text-danger" aria-hidden="true" />;
  return <Circle className="h-3.5 w-3.5 text-faint" aria-hidden="true" />;
}

function ProofField({ ok, label, value }: { ok: boolean; label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-line py-1.5 last:border-b-0">
      <span className="flex items-center gap-1.5 text-[10.5px] text-muted">
        <Check
          className={cn("h-3 w-3", ok ? "text-success" : "text-danger")}
          aria-hidden="true"
        />
        {label}
      </span>
      <span className={cn("mono text-[10.5px]", ok ? "text-ink" : "text-danger")}>{value}</span>
    </div>
  );
}

export function DemoHero({
  onRun,
  running,
  steps,
  result,
  error,
  disabled,
  waiting,
}: {
  onRun: () => void;
  running: boolean;
  steps: DemoStep[];
  result: DemoResult;
  error: string | null;
  disabled: boolean;
  waiting: boolean;
}) {
  const rejected = result.rejected;
  const committed = result.committed;

  return (
    <section className="panel" aria-labelledby="demo-hero-heading">
      <div className="grid gap-6 px-5 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          <h2
            id="demo-hero-heading"
            className="max-w-[18ch] text-[28px] font-semibold leading-[1.1] tracking-tight text-ink sm:text-[34px]"
          >
            Give your agent a trading key, not your account.
          </h2>
          <p className="mt-3 max-w-[58ch] text-[13.5px] leading-6 text-muted">
            Every order is checked on-chain against your mandate and the post-trade margin. If any
            rule fails, the whole transaction, fill included, reverts.
          </p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center">
            <Button
              variant="primary"
              size="lg"
              className="w-full sm:w-auto"
              onClick={onRun}
              loading={running}
              disabled={disabled}
            >
              Run the demo
            </Button>
            <Button asChild variant="secondary" size="lg" className="w-full sm:w-auto">
              <Link href="/execution">Open Execute</Link>
            </Button>
          </div>
          <div className="mt-2 min-h-[18px]">
            {waiting ? (
              <p className="text-[11px] text-warning" role="status">
                Waiting for sandbox readiness before a real run can start.
              </p>
            ) : null}
          </div>
          {error ? (
            <div className="mt-4 border border-danger/40 bg-danger/[0.05] px-3 py-2.5">
              <p className="text-[11.5px] leading-5 text-danger">{error}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={onRun} disabled={disabled}>
                  Retry the demo
                </Button>
                <Button asChild size="sm" variant="ghost">
                  <Link href="/execution?mode=replay">View recorded replay</Link>
                </Button>
              </div>
            </div>
          ) : null}
        </div>

        <div className="min-w-0 rounded-md border border-line bg-raised/30 p-3">
          <p className="text-[10px] font-medium uppercase tracking-[0.08em] text-faint">
            Demo steps · real API calls
          </p>
          <ol className="mt-2 space-y-1.5" aria-live="polite">
            {steps.map((step) => (
              <li key={step.key} className="flex items-start gap-2">
                <span className="mt-0.5">
                  <StepIcon status={step.status} />
                </span>
                <span
                  className={cn(
                    "text-[11.5px] leading-4",
                    step.status === "active"
                      ? "font-medium text-ink"
                      : step.status === "error"
                        ? "text-danger"
                        : step.status === "done"
                          ? "text-muted"
                          : "text-faint",
                  )}
                >
                  {step.label}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>

      {committed || rejected ? (
        <div className="grid gap-3 border-t border-line px-5 py-4 sm:px-6 lg:grid-cols-2">
          <div className="border border-success/30 bg-success/[0.04] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-semibold text-success">Committed</span>
              <span className="mono text-[10px] text-faint">
                {committed?.execution.signature
                  ? shortRef(committed.execution.signature, 8, 6)
                  : "awaiting result"}
              </span>
            </div>
            <p className="mt-1 text-[10.5px] leading-4 text-muted">
              {committed
                ? `Buy ${committed.order.numBaseLots} @ ${committed.order.priceInTicks} · ordersUsed ${committed.state.ordersUsedBefore} → ${committed.state.ordersUsedAfter}`
                : "The Normal order has not completed yet."}
            </p>
          </div>
          <div className="border border-danger/30 bg-danger/[0.04] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-semibold text-danger">
                Rejected and rolled back
              </span>
              <span className="mono text-[10px] text-faint">
                {rejected?.refusal?.rule ?? rejected?.refusal?.name ?? "awaiting result"}
              </span>
            </div>
            {rejected ? (
              <div className="mt-2">
                <ProofField
                  ok={rejected.state.traderBytesUnchanged}
                  label="Trader bytes"
                  value={rejected.state.traderBytesUnchanged ? "unchanged" : "changed"}
                />
                <ProofField
                  ok={rejected.state.mandateBytesUnchanged}
                  label="Mandate bytes"
                  value={rejected.state.mandateBytesUnchanged ? "unchanged" : "changed"}
                />
                <ProofField
                  ok={rejected.state.positionUnchanged}
                  label="Position"
                  value={rejected.state.positionUnchanged ? "unchanged" : "changed"}
                />
                <ProofField
                  ok={rejected.state.marginUnchanged}
                  label="Margin"
                  value={rejected.state.marginUnchanged ? "unchanged" : "changed"}
                />
                <ProofField
                  ok={rejected.state.mandateCountersUnchanged}
                  label="Orders used"
                  value={`${rejected.state.ordersUsedBefore} → ${rejected.state.ordersUsedAfter}`}
                />
                <ProofField
                  ok={rejected.state.lastOrderSlotBefore === rejected.state.lastOrderSlotAfter}
                  label="Last order slot"
                  value={`${rejected.state.lastOrderSlotBefore} → ${rejected.state.lastOrderSlotAfter}`}
                />
              </div>
            ) : (
              <p className="mt-1 text-[10.5px] leading-4 text-muted">
                The breaching order has not completed yet.
              </p>
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}

