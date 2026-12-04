import type { LimitsResponse, SessionInfo } from "@/lib/api";
import { shortRef } from "@/lib/format";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 px-4 py-2.5">
      <dt className="text-[9.5px] text-faint">{label}</dt>
      <dd className="mt-0.5 truncate text-[11.5px] text-ink">{children}</dd>
    </div>
  );
}

export function OperationsHeader({
  session,
  label,
  limits,
}: {
  session: SessionInfo | null;
  label: string | null;
  limits: LimitsResponse | undefined;
}) {
  const agent = !session
    ? { text: "No agent", tone: "bg-faint", color: "text-muted" }
    : limits?.expired
      ? { text: "Expired", tone: "bg-danger", color: "text-danger" }
      : limits?.paused
        ? { text: "Paused", tone: "bg-warning", color: "text-warning" }
        : { text: "Authorized", tone: "bg-accent", color: "text-accent" };

  return (
    <dl className="grid grid-cols-2 divide-x divide-y divide-line border-y border-line sm:grid-cols-3 lg:grid-cols-6 lg:divide-y-0">
      <Field label="Session">
        <span className="mono">{label ?? "None"}</span>
        <span className="ml-2 text-[10px] text-faint">LiteSVM</span>
      </Field>
      <Field label="Agent status">
        <span className="inline-flex items-center gap-1.5">
          <span className={`h-1.5 w-1.5 ${agent.tone}`} aria-hidden="true" />
          <span className={agent.color}>{agent.text}</span>
        </span>
      </Field>
      <Field label="Agent">
        {session ? (
          <span className="mono" title={session.agent}>
            {shortRef(session.agent, 6, 4)}
          </span>
        ) : (
          <span className="text-faint">—</span>
        )}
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
      <Field label="Preset">
        {session ? (
          <span className={session.preset === "risk_breach" ? "text-danger" : "text-ink"}>
            {session.preset === "risk_breach" ? "Risk breach" : "Normal"}
          </span>
        ) : (
          <span className="text-faint">—</span>
        )}
      </Field>
    </dl>
  );
}
