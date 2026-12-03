import type { PositionResponse, StateComparison } from "@/lib/api";
import { formatBaseLots, formatInteger } from "@/lib/format";

export function CommittedTransition({
  state,
  position,
  showPosition = true,
}: {
  state: StateComparison;
  position: PositionResponse | undefined;
  showPosition?: boolean;
}) {
  return (
    <section className="border border-accent/30 border-l-2 border-l-accent bg-accent/[0.03]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <h3 className="text-[11.5px] font-semibold text-ink">Committed state transition</h3>
        <span className="mono text-[9.5px] uppercase tracking-[0.08em] text-accent">
          committed
        </span>
      </div>
      <div className="grid gap-x-4 gap-y-2 px-4 py-3 sm:grid-cols-2">
        <EvidenceField
          label="Orders used"
          value={`${formatInteger(state.ordersUsedBefore)} → ${formatInteger(state.ordersUsedAfter)}`}
        />
        <EvidenceField
          label="Last order slot"
          value={`${formatInteger(state.lastOrderSlotBefore)} → ${formatInteger(state.lastOrderSlotAfter)}`}
        />
        <EvidenceField
          label="Trader bytes"
          value={state.traderBytesUnchanged ? "Unchanged" : "Changed"}
        />
        <EvidenceField
          label="Mandate bytes"
          value={state.mandateBytesUnchanged ? "Unchanged" : "Changed"}
        />
        {showPosition ? (
          <EvidenceField
            label="Position after commit"
            value={
              position?.position
                ? formatBaseLots(position.position.baseLots)
                : "Not captured in this record"
            }
          />
        ) : null}
        <EvidenceField label="Paused" value={state.paused ? "Yes" : "No"} />
      </div>
      <p className="border-t border-line px-4 py-2 text-[10px] leading-4 text-faint">
        Changed trader and mandate bytes are expected for a committed fill. A rejected fill is
        expected to leave both unchanged.
      </p>
    </section>
  );
}

function EvidenceField({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[9.5px] text-faint">{label}</div>
      <div className="mono mt-0.5 break-all text-[11px] text-ink">{value}</div>
    </div>
  );
}
