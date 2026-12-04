"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Loader2, RotateCcw, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useHealthQuery } from "@/hooks/use-sandbox-queries";
import { deriveWarmupState } from "@/lib/warmup";

/**
 * Global warm-up strip. It calls /health on every route (React Query dedupes),
 * shows elapsed time after 2 s, and offers the recorded replay fallback after
 * 90 s. It is fixed so appearing never shifts the page layout.
 */
export function SandboxStatus() {
  const health = useHealthQuery();
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setElapsed((value) => value + 1), 1_000);
    return () => window.clearInterval(timer);
  }, []);

  const state = deriveWarmupState({
    ready: health.data?.executionReady === true,
    executionReady: health.data?.executionReady,
    isError: health.isError,
    elapsedSeconds: elapsed,
  });

  if (state === "hidden") return null;

  if (state === "failed") {
    return (
      <div
        role="alert"
        className="fixed bottom-20 left-4 right-4 z-40 border border-danger/40 bg-surface/95 p-3 shadow-xl shadow-black/30 backdrop-blur md:bottom-4 md:left-auto md:w-[380px]"
      >
        <div className="flex items-start gap-2">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-[12px] font-semibold text-ink">The sandbox did not become ready.</p>
            <p className="mt-1 text-[11px] leading-5 text-muted">
              It may be cold or offline. You can retry, or inspect a real recorded LiteSVM run.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => health.refetch()}>
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry
              </Button>
              <Button asChild size="sm" variant="ghost">
                <Link href="/execution?mode=replay">View recorded replay</Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (state === "invalid") {
    return (
      <div
        role="alert"
        className="fixed bottom-20 left-4 right-4 z-40 border border-danger/40 bg-surface/95 p-3 shadow-xl shadow-black/30 backdrop-blur md:bottom-4 md:left-auto md:w-[380px]"
      >
        <div className="flex items-start gap-2">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-[12px] font-semibold text-ink">
              Sandbox artifact provenance invalid
            </p>
            <p className="mt-1 text-[11px] leading-5 text-muted">
              Session creation and execution are disabled until every pinned hash verifies.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => health.refetch()}>
                Re-check
              </Button>
              <Button asChild size="sm" variant="ghost">
                <Link href="/infrastructure">Open System</Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const progress = Math.min(95, Math.round((elapsed / 90) * 100));
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 left-4 right-4 z-40 border border-line-strong bg-surface/95 p-3 shadow-xl shadow-black/30 backdrop-blur md:bottom-4 md:left-auto md:w-[380px]"
    >
      <div className="flex items-start gap-2">
        <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-warning" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-semibold text-ink">
            Waking the sandbox, about 30-60s on first visit
          </p>
          <p className="mt-0.5 text-[10.5px] text-muted">
            {health.isError ? "Retrying automatically… " : "Checking readiness… "}
            {elapsed}s
          </p>
          <div className="mt-2 h-1 w-full bg-line" aria-hidden="true">
            <div
              className="h-1 bg-warning transition-[width] duration-500"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
