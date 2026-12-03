import Link from "next/link";

import type { Health, LimitsResponse, MarginResponse, SessionInfo } from "@/lib/api";
import { isU64Max, toBigInt } from "@/lib/format";

interface Alert {
  tone: "danger" | "warning";
  title: string;
  detail: string;
}

function buildAlerts(
  health: Health | undefined,
  session: SessionInfo | null,
  limits: LimitsResponse | undefined,
  margin: MarginResponse | undefined,
): Alert[] {
  const alerts: Alert[] = [];
  if (health && health.artifacts.some((artifact) => !artifact.matchesExpected)) {
    alerts.push({
      tone: "danger",
      title: "Artifact hash mismatch",
      detail: "Loaded SBF bytes do not match pinned provenance.",
    });
  }
  if (session && limits) {
    if (limits.expired) {
      alerts.push({
        tone: "danger",
        title: "Mandate expired",
        detail: `Current slot ${limits.currentSlot} is past expiry ${limits.mandate.expiresAtSlot}.`,
      });
    } else if (limits.paused) {
      alerts.push({
        tone: "warning",
        title: "Agent paused",
        detail: "Guarded orders are refused before the Phoenix CPI.",
      });
    }
    if (limits.remainingOrders === "0") {
      alerts.push({
        tone: "warning",
        title: "Order allowance exhausted",
        detail: "No remaining orders in this mandate.",
      });
    }
  }
  if (margin?.margin && limits) {
    if (margin.margin.isLiquidatable) {
      alerts.push({
        tone: "danger",
        title: "Position is liquidatable",
        detail: "Hawkeye reports isLiquidatable = true.",
      });
    }
    if (
      !isU64Max(limits.mandate.maxMaintenanceMarginQuoteLots) &&
      toBigInt(margin.margin.maintenanceMarginQuoteLots) >
        toBigInt(limits.mandate.maxMaintenanceMarginQuoteLots)
    ) {
      alerts.push({
        tone: "danger",
        title: "Maintenance above mandate cap",
        detail: "New exposure should be refused by the program.",
      });
    }
    if (
      toBigInt(limits.mandate.minFreeCollateralQuoteLots) > 0n &&
      toBigInt(margin.margin.freeCollateralQuoteLots) <
        toBigInt(limits.mandate.minFreeCollateralQuoteLots)
    ) {
      alerts.push({
        tone: "warning",
        title: "Free collateral below floor",
        detail: "Current free collateral is below the mandate minimum.",
      });
    }
  }
  return alerts;
}

export function Attention({
  health,
  session,
  limits,
  margin,
}: {
  health: Health | undefined;
  session: SessionInfo | null;
  limits: LimitsResponse | undefined;
  margin: MarginResponse | undefined;
}) {
  const alerts = buildAlerts(health, session, limits, margin);

  return (
    <div className="px-4 py-3">
      <h2 className="text-[13px] font-semibold text-ink">Attention</h2>
      {!session ? (
        <p className="mt-2 text-[12px] leading-5 text-muted">No session to evaluate.</p>
      ) : alerts.length === 0 ? (
        <div className="mt-2 flex items-start gap-2 border border-line bg-raised/50 px-3 py-2.5">
          <span className="mt-1 h-1.5 w-1.5 shrink-0 bg-accent" aria-hidden="true" />
          <p className="text-[11.5px] leading-5 text-muted">
            No active alert in the returned state. This is not a safety guarantee; the
            on-chain mandate remains the authority.
          </p>
        </div>
      ) : (
        <ul className="mt-2 divide-y divide-line border-y border-line">
          {alerts.map((alert) => (
            <li key={alert.title} className="flex gap-2.5 py-2.5">
              <span
                className={
                  alert.tone === "danger"
                    ? "mt-1.5 h-1.5 w-1.5 shrink-0 bg-danger"
                    : "mt-1.5 h-1.5 w-1.5 shrink-0 bg-warning"
                }
                aria-hidden="true"
              />
              <span>
                <span className="block text-[11.5px] font-medium text-ink">{alert.title}</span>
                <span className="block text-[10.5px] leading-4 text-muted">{alert.detail}</span>
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 border-t border-line pt-3">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-[11px] font-medium text-ink">Environment</h3>
          <Link href="/infrastructure" className="text-[10.5px] text-muted hover:text-ink">
            Provenance
          </Link>
        </div>
        {health ? (
          <dl className="mt-1.5 space-y-1">
            <Row label="Service" value={health.ok ? "Online" : "Unhealthy"} />
            <Row
              label="Artifacts"
              value={
                health.artifacts.every((artifact) => artifact.matchesExpected)
                  ? "Hashes match"
                  : "Mismatch"
              }
            />
            <Row label="Sessions" value={`${health.sessions} / ${health.maxSessions}`} />
            <Row label="Fixture" value={health.fixture.name} />
            <Row
              label="Runtime"
              value={`sandbox ${health.versions.sandbox} · litesvm ${health.versions.litesvm}`}
            />
          </dl>
        ) : (
          <p className="mt-1.5 text-[11px] text-muted">Health data unavailable.</p>
        )}
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-[10.5px] text-muted">{label}</dt>
      <dd className="mono text-right text-[10.5px] text-ink">{value}</dd>
    </div>
  );
}
