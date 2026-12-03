import { cn } from "@/lib/utils";

export type StatusTone = "success" | "danger" | "warning" | "info" | "neutral";

const tones: Record<StatusTone, { dot: string; text: string }> = {
  success: { dot: "bg-accent", text: "text-accent" },
  danger: { dot: "bg-danger", text: "text-danger" },
  warning: { dot: "bg-warning", text: "text-warning" },
  info: { dot: "bg-blue-bright", text: "text-blue-bright" },
  neutral: { dot: "bg-faint", text: "text-muted" },
};

interface StatusIndicatorProps {
  label: string;
  tone?: StatusTone;
  detail?: string;
  className?: string;
  live?: boolean;
}

/**
 * A state marker always pairs its color with a word. Statuses are never
 * communicated by color alone.
 */
export function StatusIndicator({
  label,
  tone = "neutral",
  detail,
  className,
  live = false,
}: StatusIndicatorProps) {
  const palette = tones[tone];
  return (
    <span
      className={cn("inline-flex items-center gap-2", className)}
      role={live ? "status" : undefined}
      aria-live={live ? "polite" : undefined}
    >
      <span className={cn("h-1.5 w-1.5 shrink-0", palette.dot)} aria-hidden="true" />
      <span className={cn("text-[11px] font-medium", palette.text)}>{label}</span>
      {detail ? <span className="text-[11px] text-muted">{detail}</span> : null}
    </span>
  );
}
