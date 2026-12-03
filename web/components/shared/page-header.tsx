import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

interface PageHeaderProps {
  title: string;
  subtitle: string;
  eyebrow?: string;
  actions?: ReactNode;
  meta?: ReactNode;
  className?: string;
}

/**
 * Page headers carry two things only: what this surface is for, and the
 * actions that operate on it. The optional eyebrow is retained for callers
 * that need a short operational context, but is not used as decoration.
 */
export function PageHeader({
  title,
  subtitle,
  eyebrow,
  actions,
  meta,
  className,
}: PageHeaderProps) {
  return (
    <header className={cn("border-b border-line pb-5", className)}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          {eyebrow ? (
            <div className="mb-1.5 text-[10px] font-medium text-faint">{eyebrow}</div>
          ) : null}
          <h1 className="text-[25px] font-semibold leading-[1.1] tracking-[-0.025em] text-ink">
            {title}
          </h1>
          <p className="mt-2 max-w-[74ch] text-[12.5px] leading-5 text-muted">{subtitle}</p>
        </div>
        {actions ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </div>
      {meta ? <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">{meta}</div> : null}
    </header>
  );
}
