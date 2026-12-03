"use client";

import { useState } from "react";

import { CodeValue } from "@/components/shared/code-value";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { StatusIndicator } from "@/components/shared/status-indicator";
import { Button } from "@/components/ui/button";
import type { LimitsResponse, SessionInfo } from "@/lib/api";
import { displayLimit, formatInteger } from "@/lib/format";

export function AgentMandatePanel({
  session,
  limits,
  label,
  busy,
  onPause,
  onResume,
  onClose,
}: {
  session: SessionInfo | null;
  limits: LimitsResponse | undefined;
  label: string | null;
  busy: boolean;
  onPause: () => void;
  onResume: () => void;
  onClose: () => void;
}) {
  const [closeOpen, setCloseOpen] = useState(false);

  if (!session) {
    return (
      <div className="px-4 py-6">
        <h2 className="text-[12.5px] font-semibold text-ink">Authority</h2>
        <p className="mt-2 text-[11.5px] leading-5 text-muted">
          Start a session to delegate authority to the fixture agent and inspect the resulting
          mandate.
        </p>
      </div>
    );
  }

  const mandate = limits?.mandate;
  const status = !limits
    ? { label: "Syncing", tone: "neutral" as const }
    : limits.expired
      ? { label: "Expired", tone: "danger" as const }
      : limits.paused
        ? { label: "Paused", tone: "warning" as const }
        : { label: "Authorized", tone: "success" as const };

  return (
    <div className="px-4 py-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[12.5px] font-semibold text-ink">Agent and mandate</h2>
        <StatusIndicator label={status.label} tone={status.tone} live />
      </div>

      <div className="mt-3 space-y-2">
        <Field label="Agent">
          <CodeValue value={session.agent} truncate label="Copy agent address" />
        </Field>
        <Field label="Mandate">
          <CodeValue value={session.mandate} truncate label="Copy mandate address" />
        </Field>
      </div>

      <dl className="mt-3 divide-y divide-line border-t border-line">
        <Row label="Session" value={label ?? "—"} mono />
        <Row label="Market" value={`${session.market.symbol}-PERP`} mono />
        <Row
          label="Preset"
          value={session.preset === "risk_breach" ? "Risk breach" : "Normal"}
        />
        <Row
          label="Orders used"
          value={
            mandate
              ? `${formatInteger(mandate.ordersUsed)} / ${displayLimit(mandate.maxOrdersTotal)}`
              : "—"
          }
          mono
        />
        <Row label="Remaining" value={limits?.remainingOrders ?? "—"} mono />
        <Row
          label="Max order"
          value={mandate ? `${formatInteger(mandate.maxBaseLotsPerOrder)} lots` : "—"}
          mono
        />
        <Row
          label="Expires"
          value={mandate ? `${formatInteger(mandate.expiresAtSlot)} slot` : "—"}
          mono
        />
        <Row label="Reduce-only" value={mandate?.reduceOnly ? "Enabled" : "Disabled"} />
      </dl>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {limits?.paused ? (
          <Button size="sm" variant="secondary" onClick={onResume} loading={busy}>
            Resume
          </Button>
        ) : (
          <Button size="sm" variant="secondary" onClick={onPause} loading={busy} disabled={!limits}>
            Pause
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={() => setCloseOpen(true)}>
          Close
        </Button>
      </div>

      <ConfirmDialog
        open={closeOpen}
        onOpenChange={setCloseOpen}
        title="Close sandbox mandate?"
        description="The owner close_mandate transaction revokes guard delegation and removes this sandbox session. It does not touch a real account."
        confirmLabel="Close mandate"
        danger
        pending={busy}
        onConfirm={() => {
          onClose();
          setCloseOpen(false);
        }}
      />
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-[10px] text-faint">{label}</div>
      <div className="mt-0.5">{children}</div>
    </div>
  );
}

function Row({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <dt className="text-[10.5px] text-muted">{label}</dt>
      <dd className={mono ? "mono text-right text-[10.5px] text-ink" : "text-[10.5px] text-ink"}>
        {value}
      </dd>
    </div>
  );
}
