import { Check, Minus } from "lucide-react";

import type { StateComparison } from "@/lib/api";
import { formatInteger } from "@/lib/format";
import { cn } from "@/lib/utils";

function verified(state: StateComparison): boolean {
  return (
    state.traderBytesUnchanged &&
    state.mandateBytesUnchanged &&
    state.positionUnchanged &&
    state.marginUnchanged &&
    state.mandateCountersUnchanged &&
    state.ordersUsedBefore === state.ordersUsedAfter &&
    state.lastOrderSlotBefore === state.lastOrderSlotAfter
  );
}

interface RollbackVerificationProps {
  state: StateComparison;
  mode: "simulation" | "place";
}

/**
 * Renders only the booleans and counters returned by the sandbox. It never
 * infers "protected" from the absence of a field, and it distinguishes a
 * read-only run from an atomic rollback.
 */
export function RollbackVerification({ state, mode }: RollbackVerificationProps) {
  const unchanged = verified(state);
  const isSimulation = mode === "simulation";
  const title = isSimulation
    ? unchanged
      ? "Read-only · session state unchanged"
      : "Simulation changed session state"
    : unchanged
      ? "Atomic rollback verified"
      : "Rollback verification failed";

  const rows = [
    {
      label: "Trader account bytes",
      value: state.traderBytesUnchanged ? "Unchanged" : "Changed",
      ok: state.traderBytesUnchanged,
    },
    {
      label: "Mandate bytes",
      value: state.mandateBytesUnchanged ? "Unchanged" : "Changed",
      ok: state.mandateBytesUnchanged,
    },
    {
      label: "Position · Hawkeye view",
      value: state.positionUnchanged ? "Unchanged" : "Changed",
      ok: state.positionUnchanged,
    },
    {
      label: "Margin · Hawkeye view",
      value: state.marginUnchanged ? "Unchanged" : "Changed",
      ok: state.marginUnchanged,
    },
    {
      label: "Orders used",
      value: `${formatInteger(state.ordersUsedBefore)} → ${formatInteger(state.ordersUsedAfter)}`,
      ok: state.ordersUsedBefore === state.ordersUsedAfter,
    },
    {
      label: "Last order slot",
      value: `${formatInteger(state.lastOrderSlotBefore)} → ${formatInteger(state.lastOrderSlotAfter)}`,
      ok: state.lastOrderSlotBefore === state.lastOrderSlotAfter,
    },
  ];

  return (
    <section
      aria-label={title}
      className={cn(
        "border border-l-2",
        unchanged
          ? isSimulation
            ? "border-line border-l-warning bg-warning/[0.03]"
            : "border-line border-l-accent bg-accent/[0.03]"
          : "border-line border-l-danger bg-danger/[0.04]",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "flex h-4 w-4 items-center justify-center",
              unchanged ? (isSimulation ? "bg-warning/15" : "bg-accent/15") : "bg-danger/15",
            )}
          >
            {unchanged ? (
              <Check
                className={cn("h-3 w-3", isSimulation ? "text-warning" : "text-accent")}
                aria-hidden="true"
              />
            ) : (
              <Minus className="h-3 w-3 text-danger" aria-hidden="true" />
            )}
          </span>
          <h3 className="text-[12.5px] font-semibold text-ink">{title}</h3>
        </div>
        <span
          className={cn(
            "mono text-[9.5px] uppercase tracking-[0.08em]",
            unchanged ? (isSimulation ? "text-warning" : "text-accent") : "text-danger",
          )}
        >
          {isSimulation ? "not committed" : unchanged ? "state proof" : "inspect"}
        </span>
      </div>

      <p className="border-b border-line px-4 py-2 text-[10.5px] leading-4 text-muted">
        {isSimulation
          ? "These booleans come from the sandbox comparing the session before and after its read-only simulation. A read-only run is not an atomic rollback."
          : "These booleans come from actual before/after account reads around the committing request. No rollback indicator is hardcoded in the interface."}
      </p>

      <div className="divide-y divide-line">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-3 px-4 py-2">
            <span className="flex items-center gap-2 text-[11px] text-muted">
              {row.ok ? (
                <Check className="h-3 w-3 shrink-0 text-accent" aria-label="Verified unchanged" />
              ) : (
                <Minus className="h-3 w-3 shrink-0 text-danger" aria-label="Changed" />
              )}
              {row.label}
            </span>
            <span className={cn("mono text-[11px]", row.ok ? "text-ink" : "text-danger")}>
              {row.value}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
