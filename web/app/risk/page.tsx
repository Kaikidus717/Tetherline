"use client";

import { Lock, Pause, Play, Power } from "lucide-react";
import { useState } from "react";

import { ConstraintLedger } from "@/components/risk/constraint-ledger";
import { LiveReadings } from "@/components/risk/live-readings";
import { MandateIdentity } from "@/components/risk/mandate-identity";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { useHealthQuery, useSandboxQueries } from "@/hooks/use-sandbox-queries";
import { useSessionActions } from "@/hooks/use-session-actions";
import { useSessionStore } from "@/lib/stores/session-store";

export default function RiskPage() {
  const session = useSessionStore((state) => state.session);
  const label = useSessionStore((state) => state.label);
  const health = useHealthQuery();
  const { limits, margin, position } = useSandboxQueries();
  const actions = useSessionActions();
  const [closeOpen, setCloseOpen] = useState(false);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Risk & Mandates"
        subtitle="The owner-defined authority boundary for autonomous execution: every configured constraint, current utilization and the latest Hawkeye sandbox reading. Configuration is read-only."
        actions={
          session ? (
            <>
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
              <Button variant="danger" onClick={() => setCloseOpen(true)}>
                <Power className="h-3.5 w-3.5" aria-hidden="true" />
                Close
              </Button>
            </>
          ) : (
            <Button
              variant="primary"
              onClick={() => actions.create.mutate("default")}
              loading={actions.create.isPending}
              disabled={health.isError}
            >
              Start sandbox session
            </Button>
          )
        }
      />

      <div className="flex items-start gap-2.5 border border-line bg-surface px-3 py-2.5">
        <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-faint" aria-hidden="true" />
        <p className="text-[11px] leading-5 text-muted">
          <span className="font-medium text-ink">Read-only mandate configuration.</span> The
          sandbox exposes pause, resume and close, but no update-mandate endpoint. No editable
          configuration is implied.
        </p>
      </div>

      <MandateIdentity session={session} limits={limits.data} label={label} />

      {session && limits.data ? (
        <div className="grid items-start gap-4 xl:grid-cols-12">
          <div className="xl:col-span-8">
            <ConstraintLedger
              session={session}
              limits={limits.data}
              margin={margin.data}
              position={position.data}
            />
          </div>
          <section className="panel xl:col-span-4" aria-labelledby="live-heading">
            <div className="panel-header">
              <div>
                <h2 id="live-heading" className="panel-title">
                  Current sandbox reading
                </h2>
                <p className="mt-0.5 text-[10px] text-faint">
                  Hawkeye view · not a live venue feed
                </p>
              </div>
            </div>
            <LiveReadings
              session={session}
              limits={limits.data}
              margin={margin.data}
              position={position.data}
            />
          </section>
        </div>
      ) : (
        <section className="panel">
          <EmptyState
            icon={Lock}
            title={session ? "Reading mandate state" : "No active mandate"}
            description={
              session
                ? "The constraint ledger appears when the sandbox returns the active mandate. No utilization is inferred while the read is pending."
                : "Start a sandbox session to create the owner mandate and delegate authority to the fixture agent. The sandbox returns the full constraint set from on-chain state."
            }
          />
        </section>
      )}

      <ConfirmDialog
        open={closeOpen}
        onOpenChange={setCloseOpen}
        title="Close sandbox mandate?"
        description="This calls the owner close_mandate path, revokes guard delegation and removes the sandbox session. It does not touch a real account."
        confirmLabel="Close mandate"
        danger
        pending={actions.close.isPending}
        onConfirm={() => {
          actions.close.mutate();
          setCloseOpen(false);
        }}
      />
    </div>
  );
}
