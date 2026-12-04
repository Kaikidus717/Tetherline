"use client";

import { useState } from "react";

import { CodeValue } from "@/components/shared/code-value";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { StatusIndicator } from "@/components/shared/status-indicator";
import { Button } from "@/components/ui/button";
import type { LimitsResponse, SessionInfo } from "@/lib/api";
import { displayLimit, formatInteger } from "@/lib/format";
import { isExpiredAt, remainingSlots } from "@/lib/exact";

export function AgentMandatePanel({
  session,
  limits,
  busy,
  onPause,
  onResume,
  onClose,
}: {
  session: SessionInfo | null;
  limits: LimitsResponse | undefined;
  busy: boolean;
  onPause: () => void;
  onResume: () => void;
  onClose: () => void;
}) {
  const [closeOpen, setCloseOpen] = useState(false);

  if (!session) {
    return (
      <div className="px-4 py-6">
        <h2 className="text-[12px] font-semibold text-ink">Authority context</h2>
        <p className="mt-2 text-[11.5px] leading-5 text-muted">
          Start a session to delegate authority to the fixture agent and inspect the mandate.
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
  const remaining = mandate
    ? remainingSlots(limits.currentSlot, mandate.expiresAtSlot)
    : null;
  const expired = mandate
    ? isExpiredAt(limits.currentSlot, mandate.expiresAtSlot) || limits.expired
    : false;

  return (
    <div className="px-4 py-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[12px] font-semibold text-ink">Authority context</h2>
        <StatusIndicator label={status.label} tone={status.tone} live />
      </div>

      <div className="mt-2 grid gap-1.5">
        <div>
          <div className="text-[9.5px] text-faint">Agent</div>
          <CodeValue value={session.agent} truncate label="Copy agent address" />
        </div>
        <div>
          <div className="text-[9.5px] text-faint">Mandate</div>
          <CodeValue value={session.mandate} truncate label="Copy mandate address" />
        </div>
      </div>

      <dl className="mt-2 divide-y divide-line border-t border-line">
        <Row
          label="Order cap"
          value={
            mandate
              ? `${formatInteger(mandate.ordersUsed)} / ${displayLimit(mandate.maxOrdersTotal)}`
              : "—"
          }
        />
        <Row label="Remaining" value={limits?.remainingOrders ?? "—"} />
        <Row
          label="Lifetime"
          value={
            mandate
              ? expired
                ? "Expired"
                : `${formatInteger(remaining!.toString())} slots remaining`
              : "—"
          }
          tone={expired ? "text-danger" : "text-ink"}
        />
        <Row label="Reduce-only" value={mandate?.reduceOnly ? "Enabled" : "Disabled"} />
        <Row label="Anti-flip" value={mandate?.allowFlip ? "Allowed" : "Blocked"} />
      </dl>

      <div className="mt-2 flex flex-wrap gap-1.5">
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

function Row({
  label,
  value,
  tone = "text-ink",
}: {
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <dt className="text-[10.5px] text-muted">{label}</dt>
      <dd className={`mono text-right text-[10.5px] ${tone}`}>{value}</dd>
    </div>
  );
}
