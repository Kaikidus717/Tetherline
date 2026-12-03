"use client";

import Link from "next/link";
import { Pause, Play, RotateCcw } from "lucide-react";
import { useState } from "react";

import { ConnectPanel } from "@/components/command/connect-panel";
import { ExecutionTape } from "@/components/command/execution-tape";
import { ReadinessPanel } from "@/components/command/readiness-panel";
import { SessionOverview } from "@/components/command/session-overview";
import { StatusBand } from "@/components/command/status-band";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { useHealthQuery, useSandboxQueries } from "@/hooks/use-sandbox-queries";
import { useSessionActions } from "@/hooks/use-session-actions";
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
        title="Command Center"
        subtitle="Agent authority, account risk and execution evidence from the local LiteSVM sandbox. Every value is read from the sandbox API; unavailable data is labeled, never inferred."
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
        <ErrorState
          title="Sandbox unavailable"
          message="Start the Rust sandbox on 127.0.0.1:8787 and retry. No metrics are inferred while disconnected."
          action={
            <Button size="sm" variant="secondary" onClick={() => health.refetch()}>
              Retry
            </Button>
          }
        />
      ) : null}

      <StatusBand
        session={session}
        label={label}
        limits={limits.data}
        health={health.data}
        healthError={health.isError}
      />

      {session ? (
        <SessionOverview
          session={session}
          label={label}
          limits={limits.data}
          margin={margin.data}
          position={position.data}
          health={health.data}
          busy={actions.busy}
          onPause={() => actions.pause.mutate()}
          onResume={() => actions.resume.mutate()}
        />
      ) : (
        <div className="grid items-stretch gap-4 xl:grid-cols-12">
          <div className="xl:col-span-7">
            <ConnectPanel
              onStart={() => actions.create.mutate("default")}
              pending={actions.create.isPending}
              disabled={health.isError}
            />
          </div>
          <div className="xl:col-span-5">
            <ReadinessPanel health={health.data} loading={health.isLoading} />
          </div>
        </div>
      )}

      <section className="panel" aria-labelledby="tape-heading">
        <div className="panel-header">
          <h2 id="tape-heading" className="panel-title">
            Recent execution activity
          </h2>
          <div className="flex items-center gap-3">
            <span className="hidden text-[10px] text-faint sm:inline">
              In-memory · this browser session
            </span>
            <Link href="/history" className="text-[10.5px] text-muted hover:text-ink">
              Full session audit
            </Link>
          </div>
        </div>
        <ExecutionTape />
      </section>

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
