"use client";

import Link from "next/link";
import { Pause, Play, RotateCcw } from "lucide-react";
import { useState } from "react";

import { ConnectPanel } from "@/components/command/connect-panel";
import { SessionOverview } from "@/components/command/session-overview";
import { EnforcementDiagram } from "@/components/charts/enforcement-diagram";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { useHealthQuery, useSandboxQueries } from "@/hooks/use-sandbox-queries";
import { useSessionActions } from "@/hooks/use-session-actions";
import { isWarmingError } from "@/lib/api";
import { useSessionStore } from "@/lib/stores/session-store";

export default function CommandCenterPage() {
  const session = useSessionStore((state) => state.session);
  const label = useSessionStore((state) => state.label);
  const health = useHealthQuery();
  const { limits, margin, position } = useSandboxQueries();
  const actions = useSessionActions();
  const [resetOpen, setResetOpen] = useState(false);

  return (
    <div className="space-y-5">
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

      {health.isError ? (
        isWarmingError(health.error) ? (
          <ErrorState
            title="Sandbox is warming up"
            message="Render free instances wake in about a minute. Readiness checks retry automatically; session creation stays disabled until the sandbox reports executionReady=true."
            action={
              <Button size="sm" variant="secondary" onClick={() => health.refetch()}>
                Check again
              </Button>
            }
          />
        ) : (
          <ErrorState
            title="Sandbox unavailable"
            message="The sandbox service is unreachable. No metrics are inferred while disconnected."
            action={
              <Button size="sm" variant="secondary" onClick={() => health.refetch()}>
                Retry
              </Button>
            }
          />
        )
      ) : health.data && health.data.executionReady === false ? (
        <ErrorState
          title="Sandbox provenance invalid"
          message="A required program artifact is missing or does not match its pinned hash. Session creation is disabled until the sandbox reports verified provenance."
          action={
            <Button size="sm" variant="secondary" onClick={() => health.refetch()}>
              Re-check
            </Button>
          }
        />
      ) : null}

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
          <div className="xl:col-span-7">
            <ConnectPanel
              onStart={() => actions.create.mutate("default")}
              pending={actions.create.isPending}
              disabled={health.isError || health.data?.executionReady !== true}
            />
          </div>
          <div className="space-y-4 xl:col-span-5">
            <EnforcementDiagram variant="vertical" />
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
