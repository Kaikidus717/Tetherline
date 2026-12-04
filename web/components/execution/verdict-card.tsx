"use client";

import { Check, Minus } from "lucide-react";

import { OutcomeBadge } from "@/components/shared/outcome-badge";
import type { ExecutionEvidence } from "@/hooks/use-execution";
import type { PositionResponse } from "@/lib/api";
import { shortRef } from "@/lib/format";
import { cn } from "@/lib/utils";

function Comparison({
  label,
  before,
  after,
  ok,
}: {
  label: string;
  before: string;
  after: string;
  ok?: boolean;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 border-b border-line py-1.5 last:border-b-0">
      <span className="text-[10.5px] text-muted">{label}</span>
      <span className="mono text-[10.5px] text-faint">{before}</span>
      <span className="flex items-center gap-1.5">
        <span aria-hidden="true" className="text-faint">
          →
        </span>
        <span className="mono text-[10.5px] text-ink">{after}</span>
        {ok === undefined ? null : ok ? (
          <Check className="h-3 w-3 text-success" aria-label="unchanged" />
        ) : (
          <Minus className="h-3 w-3 text-faint" aria-label="changed" />
        )}
      </span>
    </div>
  );
}

/**
 * The authoritative verdict, above the margin charts. It uses only fields the
 * sandbox returns; the byte proof is a comparison boolean, not a hash.
 */
export function VerdictCard({
  evidence,
  position,
}: {
  evidence: ExecutionEvidence | null;
  position: PositionResponse | undefined;
}) {
  if (!evidence) {
    return (
      <section className="panel" aria-labelledby="verdict-heading">
        <div className="panel-header">
          <h2 id="verdict-heading" className="panel-title">
            Verdict
          </h2>
          <span className="text-[11px] text-faint">Not run</span>
        </div>
        <p className="px-4 py-6 text-[12px] leading-5 text-muted">
          Run a simulation or execute an order. The verdict appears only after the sandbox
          responds.
        </p>
      </section>
    );
  }

  const { response, mode } = evidence;
  const { state } = response;
  const isSimulation = mode === "simulate";
  const accepted = response.accepted;
  const title = isSimulation
    ? accepted
      ? "Preview accepted"
      : "Preview refused"
    : accepted
      ? "Committed"
      : "Rejected and rolled back";
  const tone = isSimulation
    ? accepted
      ? "warning"
      : "danger"
    : accepted
      ? "success"
      : "danger";

  const positionBefore = isSimulation
    ? (position?.position.baseLots ?? "—")
    : accepted
      ? "—"
      : (position?.position.baseLots ?? "—");
  const positionAfter = isSimulation
    ? (response.postPosition?.baseLots ?? "—")
    : (position?.position.baseLots ?? "—");
  const positionOk = !isSimulation && !accepted ? state.positionUnchanged : undefined;

  const proofRows = [
    { label: "Trader bytes", ok: state.traderBytesUnchanged },
    { label: "Mandate bytes", ok: state.mandateBytesUnchanged },
    { label: "Position", ok: state.positionUnchanged },
    { label: "Margin", ok: state.marginUnchanged },
    { label: "Counters", ok: state.mandateCountersUnchanged },
    {
      label: "Last slot",
      ok: state.lastOrderSlotBefore === state.lastOrderSlotAfter,
    },
  ];

  return (
    <section
      className={cn(
        "panel border-l-2",
        tone === "danger"
          ? "border-l-danger"
          : tone === "success"
            ? "border-l-success"
            : "border-l-warning",
      )}
      aria-labelledby="verdict-heading"
    >
      <div className="panel-header">
        <div className="flex items-center gap-2">
          <h2 id="verdict-heading" className="panel-title">
            Verdict
          </h2>
          <OutcomeBadge outcome={response.execution.outcome} />
        </div>
        <span className="mono text-[10px] text-faint">
          {response.execution.signature ? shortRef(response.execution.signature, 8, 6) : mode}
        </span>
      </div>
      <div className="px-4 py-3" aria-live="polite">
        <p
          className={cn(
            "text-[17px] font-semibold",
            tone === "danger"
              ? "text-danger"
              : tone === "success"
                ? "text-success"
                : "text-warning",
          )}
        >
          {title}
        </p>
        {!accepted && response.refusal ? (
          <p className="mt-1 text-[11.5px] leading-5 text-muted">
            <span className="mono text-danger">
              {response.refusal.rule ?? response.refusal.name}
            </span>
            {response.refusal.actual && response.refusal.limit
              ? ` · actual ${response.refusal.actual} / limit ${response.refusal.limit}`
              : null}
            {response.refusal.message ? ` · ${response.refusal.message}` : null}
          </p>
        ) : null}
        {accepted && response.fill ? (
          <p className="mt-1 text-[11px] text-muted">
            Filled {response.fill.size} @ {response.fill.price}; ordersUsed{" "}
            {response.fill.ordersUsed}.
          </p>
        ) : null}

        <div className="mt-3">
          <Comparison
            label="orders_used"
            before={state.ordersUsedBefore}
            after={state.ordersUsedAfter}
            ok={state.ordersUsedBefore === state.ordersUsedAfter}
          />
          <Comparison
            label="last_order_slot"
            before={state.lastOrderSlotBefore}
            after={state.lastOrderSlotAfter}
            ok={state.lastOrderSlotBefore === state.lastOrderSlotAfter}
          />
          <Comparison
            label="position (base lots)"
            before={positionBefore}
            after={positionAfter}
            ok={positionOk}
          />
        </div>

        <p className="mt-3 text-[10px] leading-4 text-faint">
          Byte proof compares the actual trader/mandate accounts before and after the request; the
          API returns booleans, not hashes.
        </p>
        <div className="mt-2 grid grid-cols-2 gap-x-3">
          {proofRows.map((row) => (
            <span key={row.label} className="flex items-center gap-1.5 text-[10px] text-muted">
              {row.ok ? (
                <Check className="h-3 w-3 text-success" aria-label="unchanged" />
              ) : (
                <Minus className="h-3 w-3 text-faint" aria-label="changed" />
              )}
              {row.label}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

