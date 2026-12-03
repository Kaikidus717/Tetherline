"use client";

import { useSessionStore } from "@/lib/stores/session-store";
import { formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";

export function SessionIndicator({ className }: { className?: string }) {
  const session = useSessionStore((state) => state.session);
  const label = useSessionStore((state) => state.label);

  if (!session || !label) {
    return (
      <div className={cn("flex items-center gap-2 text-[11px] text-muted", className)}>
        <span className="h-1.5 w-1.5 bg-faint" aria-hidden="true" />
        No session
      </div>
    );
  }

  return (
    <div
      className={cn("flex items-center gap-2 text-[11px]", className)}
      aria-label={`Sandbox session ${label} active; ${formatDuration(session.ttlSeconds)} idle TTL configured`}
    >
      <span className="h-1.5 w-1.5 bg-accent" aria-hidden="true" />
      <span className="mono text-ink">{label}</span>
      <span className="text-muted">{formatDuration(session.ttlSeconds)} idle TTL</span>
    </div>
  );
}
