"use client";

import type { Preset } from "@/lib/api";
import { cn } from "@/lib/utils";

const scenarios: Array<{ preset: Preset; label: string; description: string }> = [
  {
    preset: "default",
    label: "Normal",
    description: "A compliant order commits under the default mandate.",
  },
  {
    preset: "risk_breach",
    label: "Risk breach",
    description: "The fill fails post-trade validation and rolls back atomically.",
  },
];

export function ScenarioSelector({
  value,
  sessionPreset,
  disabled,
  onSelect,
}: {
  value: Preset;
  sessionPreset: Preset | null;
  disabled?: boolean;
  onSelect: (preset: Preset) => void;
}) {
  const active = scenarios.find((scenario) => scenario.preset === value) ?? scenarios[0];

  return (
    <section aria-label="Scenario" className="flex flex-wrap items-center gap-3">
      <div
        role="group"
        aria-label="Scenario"
        className="inline-flex rounded-lg border border-control/60 bg-surface p-1"
      >
        {scenarios.map((scenario) => {
          const isActive = value === scenario.preset;
          return (
            <button
              key={scenario.preset}
              type="button"
              aria-pressed={isActive}
              disabled={disabled}
              onClick={() => onSelect(scenario.preset)}
              className={cn(
                "rounded-md px-3.5 py-1.5 text-[13px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50",
                isActive
                  ? scenario.preset === "risk_breach"
                    ? "bg-danger/15 text-danger"
                    : "bg-accent/15 text-accent"
                  : "text-muted hover:text-ink",
              )}
            >
              {scenario.label}
            </button>
          );
        })}
      </div>
      <p className="min-w-0 flex-1 text-[13px] text-muted">{active.description}</p>
      <span className="text-[12px] text-faint">
        {sessionPreset ? "Preset fixed for this session" : "Applied at session start"}
      </span>
    </section>
  );
}
