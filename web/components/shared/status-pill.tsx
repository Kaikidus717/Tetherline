import { AlertTriangle, CheckCircle2, Info, MinusCircle, XCircle, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

type Tone = "success" | "warning" | "danger" | "neutral" | "accent";

const config: Record<Tone, { icon: LucideIcon; className: string }> = {
  success: { icon: CheckCircle2, className: "border-success/40 bg-success/[0.08] text-success" },
  warning: { icon: AlertTriangle, className: "border-warning/40 bg-warning/[0.08] text-warning" },
  danger: { icon: XCircle, className: "border-danger/40 bg-danger/[0.08] text-danger" },
  neutral: { icon: MinusCircle, className: "border-line bg-elevated/60 text-muted" },
  accent: { icon: Info, className: "border-accent/40 bg-accent/[0.08] text-accent" },
};

/** Icon + word + color: status is never carried by color alone. */
export function StatusPill({
  tone = "neutral",
  label,
  className,
}: {
  tone?: Tone;
  label: string;
  className?: string;
}) {
  const { icon: Icon, className: toneClasses } = config[tone];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[12px] font-medium",
        toneClasses,
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {label}
    </span>
  );
}
