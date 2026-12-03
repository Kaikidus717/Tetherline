import Link from "next/link";

import { cn } from "@/lib/utils";

/**
 * Typographic wordmark only. No approved TETHERLINE logo asset exists in the
 * repository, so the shell uses the name rather than inventing a mark.
 */
export function BrandWordmark({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      className={cn(
        "group inline-flex items-center gap-3 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
        className,
      )}
      aria-label="TETHERLINE Command Center"
    >
      <span className="h-5 w-px bg-accent" aria-hidden="true" />
      <span className="flex flex-col">
        <span className="text-[15px] font-semibold leading-none tracking-[0.14em] text-ink">
          TETHERLINE
        </span>
        <span className="mt-1 text-[8.5px] font-medium leading-none tracking-[0.2em] text-muted">
          EXECUTION CONTROL
        </span>
      </span>
    </Link>
  );
}
