import { cn } from "@/lib/utils";

const toneClass = {
  neutral: "text-ink",
  accent: "text-accent",
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
} as const;

export function KpiTile({
  label,
  value,
  unit,
  context,
  tone = "neutral",
  className,
}: {
  label: string;
  value: string;
  unit?: string;
  context?: string;
  tone?: keyof typeof toneClass;
  className?: string;
}) {
  return (
    <div className={cn("rounded-card border border-line bg-surface p-5", className)}>
      <div className="text-[12px] font-medium text-muted">{label}</div>
      <div className="mt-2 flex items-baseline gap-1.5">
        <span
          className={cn(
            "tnum text-[28px] font-semibold leading-8 tracking-tight",
            toneClass[tone],
          )}
        >
          {value}
        </span>
        {unit ? <span className="text-[12px] text-faint">{unit}</span> : null}
      </div>
      {context ? <p className="mt-1.5 text-[12px] leading-4 text-faint">{context}</p> : null}
    </div>
  );
}
