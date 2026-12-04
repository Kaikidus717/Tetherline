"use client";

import { Button } from "@/components/ui/button";
import { useScenarioRun } from "@/hooks/use-scenario-run";
import { cn } from "@/lib/utils";

import { ScenarioResults } from "./scenario-results";

export function ScenarioBoard() {
  const run = useScenarioRun();
  const percent = Math.round((run.progress / 20) * 100);

  return (
    <div className="space-y-3">
      <section className="panel" aria-labelledby="scenario-run-heading">
        <div className="panel-header">
          <div>
            <h2 id="scenario-run-heading" className="panel-title">
              Run the 20-scenario fixture
            </h2>
            <p className="mt-0.5 text-[10.5px] text-faint">
              Real read-only simulate calls on a fresh Normal session. No orders are committed.
            </p>
          </div>
          <span className="mono text-[10.5px] text-faint">
            {run.progress}/20 · {run.rows.filter((row) => row.actual === "pass").length} pass
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3 px-4 py-3">
          <Button
            variant="secondary"
            onClick={() => void run.runAll()}
            loading={run.running}
            disabled={run.running}
          >
            Run all 20 scenarios
          </Button>
          {run.running ? (
            <div className="min-w-[160px] flex-1" aria-live="polite">
              <div className="h-1 w-full bg-line" aria-hidden="true">
                <div
                  className={cn("h-1 bg-accent transition-[width] duration-300")}
                  style={{ width: `${percent}%` }}
                />
              </div>
              <p className="mt-1 text-[10px] text-muted">{run.progress} of 20 simulated</p>
            </div>
          ) : (
            <p className="text-[10.5px] text-faint">
              Expected {run.expectedPass} pass / {run.expectedRefuse} refused. Mismatches are
              highlighted, never hidden.
            </p>
          )}
        </div>
        {run.error ? (
          <p role="alert" className="border-t border-danger/30 px-4 py-2 text-[11px] text-danger">
            {run.error}
          </p>
        ) : null}
      </section>

      {run.rows.length > 0 ? (
        <ScenarioResults
          rows={run.rows}
          expectedPass={run.expectedPass}
          expectedRefuse={run.expectedRefuse}
          label="Live scenario board"
        />
      ) : null}
    </div>
  );
}
