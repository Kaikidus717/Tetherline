import { CodeValue } from "@/components/shared/code-value";
import { StatusIndicator } from "@/components/shared/status-indicator";
import type { LimitsResponse, SessionInfo } from "@/lib/api";

export function MandateIdentity({
  session,
  limits,
  label,
}: {
  session: SessionInfo | null;
  limits: LimitsResponse | undefined;
  label: string | null;
}) {
  const status = !session
    ? { label: "No session", tone: "neutral" as const }
    : !limits
      ? { label: "Syncing", tone: "neutral" as const }
      : limits.expired
        ? { label: "Expired", tone: "danger" as const }
        : limits.paused
          ? { label: "Paused", tone: "warning" as const }
          : { label: "Active", tone: "success" as const };

  if (!session) {
    return (
      <div className="flex items-center justify-between gap-3 border-y border-line px-3 py-2.5">
        <span className="text-[11px] text-muted">Mandate identity</span>
        <StatusIndicator label={status.label} tone={status.tone} live />
      </div>
    );
  }

  return (
    <section className="border-y border-line bg-surface/40" aria-label="Mandate identity">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted">
          <StatusIndicator label={status.label} tone={status.tone} live />
          <span>
            Session <span className="mono text-ink">{label ?? "—"}</span>
          </span>
          <span>
            Market <span className="mono text-ink">{session.market.symbol}-PERP</span>
          </span>
          <span>
            Preset{" "}
            <span className="text-ink">
              {session.preset === "risk_breach" ? "Risk breach" : "Normal"}
            </span>
          </span>
        </div>
        <span className="text-[10px] text-faint">
          Owner-defined · read-only sandbox preset
        </span>
      </div>
      <dl className="grid grid-cols-2 border-t border-line sm:grid-cols-3 xl:grid-cols-6">
        <Identifier label="Owner" value={session.owner} />
        <Identifier label="Agent" value={session.agent} />
        <Identifier label="Phoenix trader" value={session.traderAccount} />
        <Identifier label="Mandate PDA" value={session.mandate} />
        <Identifier label="Guard PDA" value={session.guard} />
        <Identifier label="Orderbook" value={session.orderbook} />
      </dl>
    </section>
  );
}

function Identifier({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 border-t border-line px-3 py-1.5 first:border-t-0 sm:border-l sm:border-t-0 sm:first:border-l-0 xl:border-t-0">
      <dt className="text-[9px] text-faint">{label}</dt>
      <dd className="mt-0.5">
        <CodeValue value={value} truncate label={`Copy ${label}`} />
      </dd>
    </div>
  );
}
