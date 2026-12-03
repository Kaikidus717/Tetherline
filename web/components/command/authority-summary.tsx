import Link from "next/link";

import { CodeValue } from "@/components/shared/code-value";
import { StatusIndicator } from "@/components/shared/status-indicator";
import { Button } from "@/components/ui/button";
import type { LimitsResponse, SessionInfo } from "@/lib/api";
import { displayLimit, formatInteger } from "@/lib/format";

export function AuthoritySummary({
  session,
  limits,
  label,
  busy,
  onPause,
  onResume,
}: {
  session: SessionInfo | null;
  limits: LimitsResponse | undefined;
  label: string | null;
  busy: boolean;
  onPause: () => void;
  onResume: () => void;
}) {
  if (!session) {
    return (
      <div className="px-4 py-6">
        <h2 className="text-[13px] font-semibold text-ink">Authority</h2>
        <p className="mt-2 text-[12px] leading-5 text-muted">
          No delegated agent authority exists until a sandbox session starts.
        </p>
        <Button asChild size="sm" variant="secondary" className="mt-3">
          <Link href="/execution">Open Execution Terminal</Link>
        </Button>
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
      <div className="flex items-center justify-between gap-2 pb-3">
        <h2 className="text-[13px] font-semibold text-ink">Authority</h2>
        <StatusIndicator label={status.label} tone={status.tone} live />
      </div>

      <dl className="divide-y divide-line border-t border-line">
        <div className="py-2">
          <dt className="text-[10px] text-faint">Agent</dt>
          <dd className="mt-0.5">
            <CodeValue value={session.agent} truncate label="Copy agent address" />
          </dd>
        </div>
        <div className="py-2">
          <dt className="text-[10px] text-faint">Mandate</dt>
          <dd className="mt-0.5">
            <CodeValue value={session.mandate} truncate label="Copy mandate address" />
          </dd>
        </div>
        <Row label="Session" value={label ?? "—"} mono />
        <Row label="Preset" value={session.preset === "risk_breach" ? "Risk breach" : "Normal"} />
        <Row label="Market" value={`${session.market.symbol}-PERP`} mono />
        <Row
          label="Order cap"
          value={
            mandate
              ? `${formatInteger(mandate.ordersUsed)} / ${displayLimit(mandate.maxOrdersTotal)}`
              : "—"
          }
          mono
        />
        <Row
          label="Expires slot"
          value={mandate ? formatInteger(mandate.expiresAtSlot) : "—"}
          mono
        />
        <Row label="Reduce-only" value={mandate?.reduceOnly ? "Enabled" : "Disabled"} />
        <Row label="Anti-flip" value={mandate?.allowFlip ? "Allowed" : "Blocked"} />
      </dl>

      <div className="mt-3 flex flex-wrap gap-2">
        {limits?.paused ? (
          <Button size="sm" variant="secondary" onClick={onResume} loading={busy}>
            Resume agent
          </Button>
        ) : (
          <Button size="sm" variant="secondary" onClick={onPause} loading={busy}>
            Pause agent
          </Button>
        )}
        <Button asChild size="sm" variant="ghost">
          <Link href="/execution">Open Execution Terminal</Link>
        </Button>
      </div>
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
      <dt className="text-[11px] text-muted">{label}</dt>
      <dd className={mono ? "mono text-right text-[11px] text-ink" : "text-[11px] text-ink"}>
        {value}
      </dd>
    </div>
  );
}
