"use client";

import Link from "next/link";
import { Pause, Play, RotateCcw } from "lucide-react";
import { useState } from "react";

import { EnforcementDiagram } from "@/components/charts/enforcement-diagram";
import { ConnectPanel } from "@/components/command/connect-panel";
import { DemoHero } from "@/components/command/demo-hero";
import { AgentConnectPanel } from "@/components/command/agent-connect-panel";
import { ProofStrip } from "@/components/command/proof-strip";
import { SessionOverview } from "@/components/command/session-overview";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { useDemoRun } from "@/hooks/use-demo-run";
import { useHealthQuery, useSandboxQueries } from "@/hooks/use-sandbox-queries";
import { useSessionActions } from "@/hooks/use-session-actions";
import type { OrderResponse } from "@/lib/api";
import { enforcementHighlight } from "@/lib/enforcement";
import { useHistoryStore } from "@/lib/stores/history-store";
import { useSessionStore } from "@/lib/stores/session-store";

export default function CommandCenterPage() {
  const session = useSessionStore((state) => state.session);
  const label = useSessionStore((state) => state.label);
  const health = useHealthQuery();
  const { limits, margin, position } = useSandboxQueries();
  const actions = useSessionActions();
  const demo = useDemoRun();
  const records = useHistoryStore((state) => state.records);
  const [resetOpen, setResetOpen] = useState(false);

  const lastPlace = records.find((record) => record.mode === "place");
  const highlightResponse: OrderResponse | null =
    demo.result.rejected ??
    demo.result.committed ??
    (lastPlace ? ({ ...lastPlace.response, sessionId: "" } as OrderResponse) : null);
  const highlight = enforcementHighlight(highlightResponse);
  const ready = health.data?.executionReady === true;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Overview"
        subtitle="Your agent's limits, margin and latest orders."
        actions={
          session ? (
            <>
              <Button asChild variant="primary">
                <Link href="/execution">Execution terminal</Link>
              </Button>
              {limits.data?.paused ? (
                <Button
                  variant="secondary"
                  onClick={() => actions.resume.mutate()}
                  loading={actions.busy}
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Resume
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  onClick={() => actions.pause.mutate()}
                  loading={actions.busy}
                  disabled={!limits.data}
                >
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  Pause
                </Button>
              )}
              <Button variant="ghost" onClick={() => setResetOpen(true)}>
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset
              </Button>
            </>
          ) : undefined
        }
      />

      <DemoHero
        onRun={() => void demo.run()}
        running={demo.running}
        steps={demo.steps}
        result={demo.result}
        error={demo.error}
        disabled={!ready || demo.running || actions.busy}
        waiting={!ready && !health.isError}
      />

      {health.data && health.data.executionReady === false ? (
        <ErrorState
          title="Sandbox provenance invalid"
          message="A required program artifact is missing or does not match its pinned hash. Session creation and execution are disabled until the sandbox reports verified provenance."
          action={
            <Button size="sm" variant="secondary" onClick={() => health.refetch()}>
              Re-check
            </Button>
          }
        />
      ) : null}

      <EnforcementDiagram highlight={highlight} />
      <ProofStrip />
      <AgentConnectPanel />

      {session ? (
        <SessionOverview
          session={session}
          label={label}
          limits={limits.data}
          margin={margin.data}
          position={position.data}
        />
      ) : (
        <div className="grid items-stretch gap-4 xl:grid-cols-12">
          <div className="xl:col-span-8">
            <ConnectPanel
              onStart={() => actions.create.mutate("default")}
              pending={actions.create.isPending}
              disabled={!ready}
            />
          </div>
          <div className="xl:col-span-4">
            <section className="panel h-full px-5 py-4" aria-labelledby="what-next-heading">
              <h2 id="what-next-heading" className="panel-title">
                What happens next
              </h2>
              <p className="mt-2 text-[11.5px] leading-5 text-muted">
                A session creates one LiteSVM VM with a real Phoenix fixture, a delegated guard and
                an owner mandate. The first read is the mandate; the first write is an order.
              </p>
              <p className="mt-2 text-[11.5px] leading-5 text-faint">
                No wallet, keys or funds are involved. No result is mocked locally.
              </p>
            </section>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        title="Reset sandbox fixture?"
        description="Rebuilds the LiteSVM fixture. It is not a real account operation; place/simulate budgets are not restored and reset has its own cap."
        confirmLabel="Reset fixture"
        pending={actions.reset.isPending}
        onConfirm={() => {
          actions.reset.mutate();
          setResetOpen(false);
        }}
      />
    </div>
  );
}
