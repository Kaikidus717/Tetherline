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
        "group inline-flex items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
        className,
      )}
      aria-label="Tetherline Overview"
    >
      <span className="h-5 w-1 rounded-full bg-accent" aria-hidden="true" />
      <span className="text-[17px] font-semibold leading-none tracking-tight text-ink">
        Tetherline
      </span>
    </Link>
  );
}
