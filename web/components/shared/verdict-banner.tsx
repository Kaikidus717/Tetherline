import { AlertTriangle, CheckCircle2, Info, XCircle, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

import { StatusPill } from "./status-pill";

export type VerdictKind =
  | "sim-pass"
  | "sim-refused"
  | "committed"
  | "rejected-rollback"
  | "rollback-incomplete";

const config: Record<
  VerdictKind,
  { title: string; description: string; icon: LucideIcon; className: string; iconClass: string }
> = {
  "sim-pass": {
    title: "Would pass. Nothing committed.",
    description: "Read-only preview. No session state changed.",
    icon: Info,
    className: "border-warning/40 bg-warning/[0.07]",
    iconClass: "text-warning",
  },
  "sim-refused": {
    title: "Would be refused. Nothing changed.",
    description: "The read-only run was rejected by a mandate rule.",
    icon: AlertTriangle,
    className: "border-warning/40 bg-warning/[0.07]",
    iconClass: "text-warning",
  },
  committed: {
    title: "Committed in simulation.",
    description: "The local sandbox committed this order. No live order was sent.",
    icon: CheckCircle2,
    className: "border-success/40 bg-success/[0.07]",
    iconClass: "text-success",
  },
  "rejected-rollback": {
    title: "Rejected and rolled back.",
    description: "The transaction failed post-trade validation and every compared field returned to its before state.",
    icon: XCircle,
    className: "border-danger/40 bg-danger/[0.06]",
    iconClass: "text-danger",
  },
  "rollback-incomplete": {
    title: "Rollback incomplete. Inspect state.",
    description: "At least one compared field changed after a rejected execution.",
    icon: XCircle,
    className: "border-danger bg-danger/[0.12]",
    iconClass: "text-danger",
  },
};

/** The signature element of the Execute screen: the verdict, stated first. */
export function VerdictBanner({
  kind,
  className,
}: {
  kind: VerdictKind;
  className?: string;
}) {
  const { title, description, icon: Icon, className: toneClasses, iconClass } = config[kind];
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn("rounded-card border p-5", toneClasses, className)}
    >
      <div className="flex flex-wrap items-start gap-3">
        <Icon className={cn("mt-0.5 h-6 w-6 shrink-0", iconClass)} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h2 className="text-[24px] font-semibold leading-8 tracking-tight text-ink">{title}</h2>
          <p className="mt-1 text-[14px] leading-5 text-muted">{description}</p>
        </div>
        {kind === "rejected-rollback" ? (
          <StatusPill tone="success" label="State unchanged" className="shrink-0" />
        ) : null}
      </div>
    </div>
  );
}
