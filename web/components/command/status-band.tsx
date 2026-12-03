import type { Health, LimitsResponse, SessionInfo } from "@/lib/api";
import { shortRef } from "@/lib/format";

interface StatusBandProps {
  session: SessionInfo | null;
  label: string | null;
  limits: LimitsResponse | undefined;
  health: Health | undefined;
  healthError: boolean;
}

function Field({
  label,
  children,
  emphasis = false,
}: {
  label: string;
  children: React.ReactNode;
  emphasis?: boolean;
}) {
  return (
    <div className="min-w-0 px-4 py-3">
      <dt className="text-[10px] font-medium text-faint">{label}</dt>
      <dd
        className={
          emphasis
            ? "mt-0.5 truncate text-[12.5px] font-semibold text-ink"
            : "mt-0.5 truncate text-[12.5px] text-ink"
        }
      >
        {children}
      </dd>
    </div>
  );
}

export function StatusBand({
  session,
  label,
  limits,
  health,
  healthError,
}: StatusBandProps) {
  const agent = !session
    ? { text: "No agent", tone: "bg-faint", color: "text-muted" }
    : limits?.expired
      ? { text: "Expired", tone: "bg-danger", color: "text-danger" }
      : limits?.paused
        ? { text: "Paused", tone: "bg-warning", color: "text-warning" }
        : { text: "Active", tone: "bg-accent", color: "text-accent" };

  const service = healthError
    ? { text: "Offline", tone: "bg-danger", color: "text-danger" }
    : !health
      ? { text: "Syncing", tone: "bg-faint", color: "text-muted" }
      : health.ok
        ? { text: "Online", tone: "bg-accent", color: "text-accent" }
        : { text: "Unhealthy", tone: "bg-danger", color: "text-danger" };

  return (
    <dl className="grid grid-cols-2 divide-x divide-y divide-line border border-line bg-surface sm:grid-cols-3 lg:grid-cols-6 lg:divide-y-0">
      <Field label="Session" emphasis>
        <span className="mono">{label ?? "None"}</span>
        <span className="ml-2 text-[11px] text-faint">LiteSVM</span>
      </Field>
      <Field label="Agent status" emphasis>
        <span className="inline-flex items-center gap-1.5">
          <span className={`h-1.5 w-1.5 ${agent.tone}`} aria-hidden="true" />
          <span className={agent.color}>{agent.text}</span>
        </span>
      </Field>
      <Field label="Mandate">
        {session ? (
          <span className="mono" title={session.mandate}>
            {shortRef(session.mandate, 6, 4)}
          </span>
        ) : (
          <span className="text-faint">—</span>
        )}
      </Field>
      <Field label="Market">
        {session ? (
          <span className="mono">{session.market.symbol}-PERP</span>
        ) : (
          <span className="text-faint">—</span>
        )}
      </Field>
      <Field label="Orders remaining">
        <span className="mono">{limits?.remainingOrders ?? "—"}</span>
        <span className="ml-1.5 text-[11px] text-faint">
          {limits ? "of mandate" : ""}
        </span>
      </Field>
      <Field label="Sandbox service" emphasis>
        <span className="inline-flex items-center gap-1.5">
          <span className={`h-1.5 w-1.5 ${service.tone}`} aria-hidden="true" />
          <span className={service.color}>{service.text}</span>
          {health ? (
            <span className="mono ml-1 text-[10px] font-normal text-faint">
              {health.versions.sandbox}
            </span>
          ) : null}
        </span>
      </Field>
    </dl>
  );
}
