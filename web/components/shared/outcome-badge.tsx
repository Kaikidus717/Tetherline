import { Badge } from "@/components/ui/badge";
import type { ExecutionOutcome } from "@/lib/api";

const outcomeConfig: Record<
  ExecutionOutcome | "failed",
  { label: string; variant: "accent" | "danger" | "warning" | "muted" | "blue" }
> = {
  read: { label: "Read", variant: "muted" },
  simulated: { label: "Simulated", variant: "warning" },
  executed: { label: "Executed", variant: "accent" },
  rejected: { label: "Rejected", variant: "danger" },
  failed: { label: "Failed", variant: "danger" },
};

export function OutcomeBadge({
  outcome,
  className,
}: {
  outcome: ExecutionOutcome | "failed";
  className?: string;
}) {
  const config = outcomeConfig[outcome];
  return (
    <Badge variant={config.variant} className={className}>
      <span
        className="h-1 w-1 bg-current"
        aria-hidden="true"
      />
      {config.label}
    </Badge>
  );
}
