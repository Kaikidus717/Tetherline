import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

/**
 * An empty surface explains what will appear and what to do next. It never
 * renders fabricated values in place of missing data.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div className={cn("flex items-start gap-3 px-4 py-6", className)}>
      <div className="flex h-8 w-8 shrink-0 items-center justify-center border border-line bg-raised">
        <Icon className="h-4 w-4 text-faint" strokeWidth={1.75} aria-hidden="true" />
      </div>
      <div className="min-w-0 max-w-[62ch]">
        <h3 className="text-[13px] font-semibold text-ink">{title}</h3>
        <p className="mt-1 text-[12px] leading-5 text-muted">{description}</p>
        {action ? <div className="mt-3">{action}</div> : null}
      </div>
    </div>
  );
}
