"use client";

import { useEffect, useState } from "react";
import { Info, X } from "lucide-react";

const STORAGE_KEY = "tetherline.simulation-notice.dismissed";

/**
 * One disclosure line under the header. Dismissible per browser session; the
 * amber Simulation badge in the header remains the persistent marker.
 */
export function SimulationNotice() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    setVisible(window.sessionStorage.getItem(STORAGE_KEY) !== "1");
  }, []);

  if (!visible) return null;

  return (
    <div className="border-b border-line bg-warning/[0.06]">
      <div className="mx-auto flex w-full max-w-[1440px] items-center gap-2 px-4 py-1.5 text-[12px] text-muted sm:px-8">
        <Info className="h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
        <p className="min-w-0">
          <span className="font-medium text-warning">Local simulation.</span> No live orders, funds
          or keys.
        </p>
        <button
          type="button"
          aria-label="Dismiss simulation notice"
          className="ml-auto inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-faint transition-colors hover:bg-elevated hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          onClick={() => {
            window.sessionStorage.setItem(STORAGE_KEY, "1");
            setVisible(false);
          }}
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}