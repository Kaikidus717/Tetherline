"use client";

import { cn } from "@/lib/utils";
import type { Preset } from "@/lib/api";

const scenarios: Array<{ preset: Preset; title: string; description: string }> = [
  {
    preset: "default",
    title: "Normal execution",
    description:
      "A compliant order. The Phoenix CPI fill becomes committed account state under the default mandate.",
  },
  {
    preset: "risk_breach",
    title: "Risk breach",
    description:
      "The mandate maintenance cap is 1. The fill is attempted, post-trade validation fails, and the transaction rolls back.",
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
  const activeLabel =
    value === "risk_breach" ? "Risk breach preset" : "Normal execution preset";

  return (
    <section aria-labelledby="scenario-heading" className="border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <div className="flex items-baseline gap-3">
          <h2 id="scenario-heading" className="text-[12px] font-semibold text-ink">
            Session scenario
          </h2>
          <span
            className={cn(
              "mono text-[10px]",
              value === "risk_breach" ? "text-danger" : "text-accent",
            )}
          >
            {activeLabel}
          </span>
        </div>
        <span className="text-[10px] text-faint">
          Fixed at session creation · changing it creates a new fixture
        </span>
      </div>

      <div className="grid md:grid-cols-2 md:divide-x md:divide-line">
        {scenarios.map((scenario) => {
          const active = value === scenario.preset;
          return (
            <button
              key={scenario.preset}
              type="button"
              aria-pressed={active}
              disabled={disabled}
              onClick={() => onSelect(scenario.preset)}
              className={cn(
                "group flex min-h-[76px] flex-col gap-1 px-4 py-3 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50",
                active ? "bg-elevated/55" : "hover:bg-elevated/25",
              )}
            >
              <span className="flex w-full items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-[12.5px] font-medium text-ink">
                  <span
                    className={cn(
                      "h-1.5 w-1.5",
                      active
                        ? scenario.preset === "risk_breach"
                          ? "bg-danger"
                          : "bg-accent"
                        : "bg-faint",
                    )}
                    aria-hidden="true"
                  />
                  {scenario.title}
                </span>
                <span
                  className={cn(
                    "mono text-[9.5px] uppercase tracking-[0.08em]",
                    active ? "text-ink" : "text-faint group-hover:text-muted",
                  )}
                >
                  {active ? "active" : "select"}
                </span>
              </span>
              <span className="max-w-[58ch] text-[11px] leading-4 text-muted">
                {scenario.description}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
