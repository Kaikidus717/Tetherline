"use client";

import { RotateCcw } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";

import { ExecutionBoundary } from "@/components/execution/execution-boundary";
import { ExecutionEvidencePanel } from "@/components/execution/execution-evidence-panel";
import { ExecutionModeToggle } from "@/components/execution/mode-toggle";
import { GuidedDemo } from "@/components/execution/guided-demo";
import { ReplayView } from "@/components/execution/replay-view";
import { ScenarioBoard } from "@/components/execution/scenario-board";
import { ScenarioSelector } from "@/components/execution/scenario-selector";
import { TerminalEmpty } from "@/components/execution/terminal-empty";
import { TerminalWorkspace } from "@/components/execution/terminal-workspace";
import { VerdictCard } from "@/components/execution/verdict-card";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { useExecution } from "@/hooks/use-execution";
import { useOrderForm } from "@/hooks/use-order-form";
import { useHealthQuery, useSandboxQueries } from "@/hooks/use-sandbox-queries";
import { useSessionActions } from "@/hooks/use-session-actions";
import type { Preset } from "@/lib/api";
import { isWarmingError } from "@/lib/api";
import { toOrderRequest } from "@/lib/order-form";
import { useSessionStore } from "@/lib/stores/session-store";

const presetLabel: Record<Preset, string> = {
  default: "normal execution",
  risk_breach: "risk breach",
};

export default function ExecutionPage() {
  return (
    <Suspense
      fallback={<div className="panel min-h-[360px]" aria-label="Loading execution terminal" />}
    >
      <ExecutionModeGate />
    </Suspense>
  );
}

function ExecutionModeGate() {
  const params = useSearchParams();
  if (params.get("mode") === "replay") {
    return <ReplayView />;
  }
  return <ExecutionPageContent />;
}

function ExecutionPageContent() {
  const session = useSessionStore((state) => state.session);
  const sessionId = useSessionStore((state) => state.sessionId);
  const sessionPreset = useSessionStore((state) => state.preset);
  const health = useHealthQuery();
  const { limits, position } = useSandboxQueries();
  const actions = useSessionActions();
  const execution = useExecution();
  const { form } = useOrderForm(session);

  const [scenario, setScenario] = useState<Preset>(sessionPreset ?? "default");
  const [pendingPreset, setPendingPreset] = useState<Preset | null>(null);
  const [switchOpen, setSwitchOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const previousSession = useRef<string | null>(sessionId);

  useEffect(() => {
    if (sessionPreset) setScenario(sessionPreset);
  }, [sessionPreset]);

  useEffect(() => {
    if (previousSession.current !== sessionId) {
      execution.clearSimulation();
      execution.clearExecution();
      previousSession.current = sessionId;
    }
  }, [execution, sessionId]);

  const requestScenario = (next: Preset) => {
    if (!session) {
      setScenario(next);
      return;
    }
    if (next === sessionPreset) {
      setScenario(next);
      return;
    }
    setPendingPreset(next);
    setSwitchOpen(true);
  };

  const confirmSwitch = async () => {
    if (!pendingPreset) return;
    try {
      await actions.restart.mutateAsync(pendingPreset);
      setScenario(pendingPreset);
      setSwitchOpen(false);
    } catch {
      setSwitchOpen(false);
    }
  };

  const canTrade = Boolean(
    session &&
      limits.data &&
      !limits.data.paused &&
      !limits.data.expired &&
      !actions.busy &&
      !health.isError &&
      health.data?.executionReady === true &&
      !execution.outcomeUnknown,
  );

  const disabledReason = !session
    ? "Start a sandbox session to trade."
    : health.isError
      ? isWarmingError(health.error)
        ? "The sandbox is starting (about a minute). Readiness retries automatically."
        : "The sandbox service is unavailable. Retry shortly."
      : !health.data
        ? "Checking sandbox readiness…"
        : health.data.executionReady === false
          ? "The sandbox reports invalid artifact provenance; execution is disabled."
          : execution.outcomeUnknown
            ? "Outcome unknown — reconcile the previous execution before submitting another order."
            : !limits.data
              ? "Reading mandate state from the sandbox…"
              : limits.data.expired
                ? "The mandate is expired. Start a new session."
                : limits.data.paused
                  ? "The mandate is paused. Resume it from the agent panel."
                  : actions.busy
                    ? "A session operation is in progress."
                    : undefined;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Execute"
        subtitle="Test an order, then commit it or watch it roll back."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ExecutionModeToggle mode="live" />
            {session ? (
              <Button
                variant="secondary"
                onClick={() => setResetOpen(true)}
                loading={actions.reset.isPending}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset simulation
              </Button>
            ) : null}
          </div>
        }
      />

      {health.isError ? (
        isWarmingError(health.error) ? (
          <ErrorState
            title="Sandbox is warming up"
            message="Render free instances wake in about a minute. Readiness checks retry automatically; trading stays disabled until /health reports executionReady=true."
            action={
              <Button size="sm" variant="secondary" onClick={() => health.refetch()}>
                Check again
              </Button>
            }
          />
        ) : (
          <ErrorState
            title="Sandbox service unavailable"
            message="The sandbox proxy could not reach the Rust simulation service. Retry in a moment."
            action={
              <Button size="sm" variant="secondary" onClick={() => health.refetch()}>
                Retry health check
              </Button>
            }
          />
        )
      ) : health.data && health.data.executionReady === false ? (
        <ErrorState
          title="Sandbox provenance invalid"
          message="A required program artifact is missing or does not match its pinned hash. Session creation and execution are disabled until the sandbox reports verified provenance."
          action={
            <Button size="sm" variant="secondary" onClick={() => health.refetch()}>
              Re-check provenance
            </Button>
          }
        />
      ) : null}

      <ScenarioSelector
        value={scenario}
        sessionPreset={sessionPreset}
        disabled={actions.busy}
        onSelect={requestScenario}
      />

      <div className="border border-line bg-surface md:hidden">
        <details>
          <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-2 px-4 py-2 text-[12px] font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent">
            Demonstration steps
            <span className="text-[12px] font-normal text-faint">Real API calls only</span>
          </summary>
          <div className="border-t border-line">
            <GuidedDemo
              session={session}
              preset={sessionPreset}
              simulation={execution.simulation}
              execution={execution.execution}
            />
          </div>
        </details>
      </div>
      <div className="hidden md:block">
        <GuidedDemo
          session={session}
          preset={sessionPreset}
          simulation={execution.simulation}
          execution={execution.execution}
        />
      </div>

      <ScenarioBoard />

      {!session ? (
        <TerminalEmpty
          preset={scenario}
          pending={actions.create.isPending}
          disabled={health.isError || health.data?.executionReady !== true}
          onStart={(preset) => actions.create.mutate(preset)}
        />
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-12">
          <div className="min-w-0 xl:sticky xl:top-20 xl:col-span-4">
            <TerminalWorkspace
              session={session}
              limits={limits.data}
              preset={sessionPreset ?? "default"}
              form={form}
              simulation={execution.simulation}
              execution={execution.execution}
              simulating={execution.simulate.isPending}
              placing={execution.place.isPending}
              canTrade={canTrade}
              disabledReason={disabledReason}
              busy={actions.busy}
              onPause={() => actions.pause.mutate()}
              onResume={() => actions.resume.mutate()}
              onClose={() => actions.close.mutate()}
              onSimulate={(values) => execution.simulate.mutate(toOrderRequest(values))}
              onExecute={(values) => execution.execute(toOrderRequest(values))}
            />
          </div>

          <div className="min-w-0 space-y-4 xl:col-span-8">
            <VerdictCard
              evidence={execution.execution ?? execution.simulation}
              position={position.data}
            />
            <ExecutionBoundary
              session={session}
              simulation={execution.simulation}
              execution={execution.execution}
              position={position.data}
            />

            <ExecutionEvidencePanel
              session={session}
              simulation={execution.simulation}
              execution={execution.execution}
              lastError={execution.lastError}
              position={position.data}
              outcomeUnknown={execution.outcomeUnknown}
              onReconcile={execution.reconcile}
              reconciling={execution.place.isPending}
            />
          </div>
        </div>
      )}

      <ConfirmDialog
        open={switchOpen}
        onOpenChange={(open) => {
          setSwitchOpen(open);
          if (!open) setScenario(sessionPreset ?? "default");
        }}
        title={`Start ${pendingPreset ? presetLabel[pendingPreset] : ""} session?`}
        description="The sandbox preset is fixed at session creation. The current session will be closed and a new fixture will be initialized with fresh state and fresh session budgets."
        confirmLabel="Switch scenario"
        danger={pendingPreset === "risk_breach"}
        pending={actions.restart.isPending}
        onConfirm={confirmSwitch}
      />

      <ConfirmDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        title="Reset simulation?"
        description="This calls the real reset endpoint and rebuilds the local fixture. It is not a live account operation. Place and simulate budgets are not restored, and reset has its own per-session cap."
        confirmLabel="Reset simulation"
        pending={actions.reset.isPending}
        onConfirm={() => {
          actions.reset.mutate();
          setResetOpen(false);
        }}
      />
    </div>
  );
}
