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

  return (
    <section className="panel" aria-labelledby="identity-heading">
      <div className="panel-header">
        <div>
          <h2 id="identity-heading" className="panel-title">
            Mandate identity
          </h2>
          <p className="mt-0.5 text-[10.5px] text-faint">
            Owner-defined authority for this sandbox session
          </p>
        </div>
        <StatusIndicator label={status.label} tone={status.tone} live />
      </div>

      {!session ? (
        <p className="px-4 py-6 text-[12px] leading-5 text-muted">
          Addresses and mandate metadata appear after a sandbox session starts.
        </p>
      ) : (
        <div className="grid gap-x-6 gap-y-3 px-4 py-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Session" value={label ?? "—"} mono />
          <Field label="Market" value={`${session.market.symbol}-PERP`} mono />
          <Field label="Preset" value={session.preset === "risk_breach" ? "Risk breach" : "Normal"} />
          <AddressField label="Owner" value={session.owner} />
          <AddressField label="Agent" value={session.agent} />
          <AddressField label="Phoenix trader" value={session.traderAccount} />
          <AddressField label="Mandate PDA" value={session.mandate} />
          <AddressField label="Guard PDA" value={session.guard} />
          <AddressField label="Orderbook" value={session.orderbook} />
        </div>
      )}
    </section>
  );
}

function Field({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="min-w-0">
      <div className="text-[9.5px] text-faint">{label}</div>
      <div className={mono ? "mono mt-0.5 truncate text-[11px] text-ink" : "mt-0.5 truncate text-[11.5px] text-ink"}>
        {value}
      </div>
    </div>
  );
}

function AddressField({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[9.5px] text-faint">{label}</div>
      <div className="mt-0.5">
        <CodeValue value={value} truncate label={`Copy ${label}`} />
      </div>
    </div>
  );
}
