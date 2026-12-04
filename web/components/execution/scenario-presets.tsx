"use client";

import type { ScenarioDefinition } from "@/lib/scenarios";
import { SCENARIOS } from "@/lib/scenarios";
import { cn } from "@/lib/utils";

export function ScenarioPresets({
  onPick,
}: {
  onPick: (scenario: ScenarioDefinition) => void;
}) {
  return (
    <details className="border border-line bg-raised/30">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-[10.5px] font-medium text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
        Scenario presets · 10 pass / 10 refuse
        <span className="text-[9px] font-normal text-faint">fills the ticket only</span>
      </summary>
      <div className="border-t border-line p-3">
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {SCENARIOS.map((scenario) => (
            <button
              key={scenario.id}
              type="button"
              onClick={() => onPick(scenario)}
              className={cn(
                "flex min-h-11 flex-col justify-center border px-2 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                scenario.expected === "pass"
                  ? "border-success/25 hover:border-success/60"
                  : "border-warning/25 hover:border-warning/60",
              )}
            >
              <span className="mono text-[10.5px] text-ink">
                {scenario.side === "bid" ? "Buy" : "Sell"} {scenario.numBaseLots} @{" "}
                {scenario.priceInTicks}
              </span>
              <span
                className={cn(
                  "text-[9px] uppercase tracking-[0.08em]",
                  scenario.expected === "pass" ? "text-success" : "text-warning",
                )}
              >
                {scenario.expected === "pass" ? "pass" : "refuse"}
              </span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-[10px] leading-4 text-faint">
          Selecting a preset only fills the ticket. Use “Run all 20 scenarios” to execute the real
          simulations.
        </p>
      </div>
    </details>
  );
}
