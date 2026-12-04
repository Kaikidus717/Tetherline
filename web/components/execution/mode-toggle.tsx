import Link from "next/link";

import { cn } from "@/lib/utils";

export type ExecutionMode = "live" | "replay";

const options: Array<{ mode: ExecutionMode; label: string; href: string }> = [
  { mode: "live", label: "Live sandbox", href: "/execution" },
  { mode: "replay", label: "Recorded replay", href: "/execution?mode=replay" },
];

export function ExecutionModeToggle({ mode }: { mode: ExecutionMode }) {
  return (
    <div
      role="group"
      aria-label="Execution mode"
      className="inline-flex rounded-md border border-control/60 bg-surface p-0.5"
    >
      {options.map((option) => {
        const active = option.mode === mode;
        return (
          <Link
            key={option.mode}
            href={option.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 items-center rounded-[3px] px-3 text-[12.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-9",
              active ? "bg-elevated text-ink" : "text-muted hover:text-ink",
            )}
          >
            {option.label}
          </Link>
        );
      })}
    </div>
  );
}
