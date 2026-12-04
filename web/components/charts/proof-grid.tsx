import { CheckCircle2, MinusCircle, RefreshCw } from "lucide-react";

import { cn } from "@/lib/utils";

export type ProofState = "unchanged" | "changed" | "unknown";

export interface ProofTile {
  label: string;
  state: ProofState;
}

const stateConfig = {
  unchanged: { icon: CheckCircle2, label: "Unchanged", className: "text-success" },
  changed: { icon: RefreshCw, label: "Changed", className: "text-muted" },
  unknown: { icon: MinusCircle, label: "Not reported", className: "text-faint" },
} as const;

/** C7: the six-tile rollback proof. A changed field after a commit is expected. */
export function ProofGrid({ tiles }: { tiles: ProofTile[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
      {tiles.map((tile) => {
        const { icon: Icon, label, className } = stateConfig[tile.state];
        return (
          <li
            key={tile.label}
            className="rounded-lg border border-line bg-raised/40 p-3"
            aria-label={`${tile.label}: ${label}`}
          >
            <Icon className={cn("h-4 w-4", className)} aria-hidden="true" />
            <div className="mt-2 text-[13px] font-medium leading-4 text-ink">{tile.label}</div>
            <div className={cn("mt-0.5 text-[12px]", className)}>{label}</div>
          </li>
        );
      })}
    </ul>
  );
}

export function proofTilesFromState(state: {
  traderBytesUnchanged: boolean;
  mandateBytesUnchanged: boolean;
  positionUnchanged: boolean;
  marginUnchanged: boolean;
  ordersUsedBefore: string;
  ordersUsedAfter: string;
  lastOrderSlotBefore: string;
  lastOrderSlotAfter: string;
}): ProofTile[] {
  return [
    { label: "Trader account", state: state.traderBytesUnchanged ? "unchanged" : "changed" },
    { label: "Mandate", state: state.mandateBytesUnchanged ? "unchanged" : "changed" },
    { label: "Position", state: state.positionUnchanged ? "unchanged" : "changed" },
    { label: "Margin", state: state.marginUnchanged ? "unchanged" : "changed" },
    {
      label: "Orders used",
      state: state.ordersUsedBefore === state.ordersUsedAfter ? "unchanged" : "changed",
    },
    {
      label: "Last order slot",
      state: state.lastOrderSlotBefore === state.lastOrderSlotAfter ? "unchanged" : "changed",
    },
  ];
}
