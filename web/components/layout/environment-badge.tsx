import { cn } from "@/lib/utils";

/**
 * Persistent environment disclosure. It is intentionally the only amber
 * marker in the global shell and it is never collapsed on small screens.
 */
export function EnvironmentBadge({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "inline-flex items-center gap-2 border border-warning/25 bg-warning/[0.04] px-2.5 py-1",
        className,
      )}
      aria-label="Environment: LiteSVM local simulation. Not live trading."
    >
      <span className="h-1.5 w-1.5 shrink-0 bg-warning" aria-hidden="true" />
      <span className="marker text-ink">LiteSVM</span>
      <span className="marker text-faint" aria-hidden="true">
        ·
      </span>
      <span className="marker text-[9px] tracking-[0.06em] text-warning sm:text-[10px] sm:tracking-[0.1em]">
        Local simulation · not live trading
      </span>
    </div>
  );
}
