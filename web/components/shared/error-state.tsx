import type { ReactNode } from "react";
import { AlertTriangle } from "lucide-react";

import { cn } from "@/lib/utils";

interface ErrorStateProps {
  title: string;
  message: string;
  action?: ReactNode;
  className?: string;
  compact?: boolean;
}

export function ErrorState({
  title,
  message,
  action,
  className,
  compact = false,
}: ErrorStateProps) {
  return (
    <div
      className={cn(
        "flex gap-3 border border-danger/30 border-l-2 border-l-danger bg-danger/[0.05]",
        compact ? "p-3" : "p-4",
        className,
      )}
      role="alert"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
      <div className="min-w-0">
        <div className="text-[12px] font-semibold text-danger">{title}</div>
        <div className="mt-1 text-[12px] leading-5 text-muted">{message}</div>
        {action ? <div className="mt-3">{action}</div> : null}
      </div>
    </div>
  );
}
