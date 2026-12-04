import type { LimitsResponse, MarginResponse, SessionInfo } from "@/lib/api";
import { formatQuoteLots, isU64Max, toBigInt } from "@/lib/format";

import { StatusPill } from "@/components/shared/status-pill";

interface Alert {
  tone: "danger" | "warning" | "neutral";
  title: string;
  detail: string;
}

function buildAlerts(
  session: SessionInfo | null,
  limits: LimitsResponse | undefined,
  margin: MarginResponse | undefined,
): Alert[] {
  if (!session) return [];
  const alerts: Alert[] = [];
  if (!limits) {
    alerts.push({
      tone: "neutral",
      title: "Mandate read pending",
      detail: "Constraint state is not evaluated until the sandbox returns the mandate.",
    });
    return alerts;
  }
  if (limits.expired) {
    alerts.push({
      tone: "danger",
      title: "Mandate expired",
      detail: `Current slot ${limits.currentSlot} is at or past expiry ${limits.mandate.expiresAtSlot}.`,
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
  if (!margin) {
    alerts.push({
      tone: "neutral",
      title: "Margin read unavailable",
      detail: "Liquidatable and maintenance checks are not evaluated from a missing reading.",
    });
    return alerts;
  }
  const decimals = session.market.quoteDecimals;
  if (margin.margin.isLiquidatable) {
    alerts.push({
      tone: "danger",
      title: "Position is liquidatable",
      detail: "Hawkeye reports isLiquidatable = true in the current sandbox reading.",
    });
  }
  if (
    !isU64Max(limits.mandate.maxMaintenanceMarginQuoteLots) &&
    toBigInt(margin.margin.maintenanceMarginQuoteLots) >
      toBigInt(limits.mandate.maxMaintenanceMarginQuoteLots)
  ) {
    alerts.push({
      tone: "danger",
      title: "Maintenance above mandate ceiling",
      detail: `Current ${formatQuoteLots(
        margin.margin.maintenanceMarginQuoteLots,
        decimals,
      )} quote exceeds the configured ${formatQuoteLots(
        limits.mandate.maxMaintenanceMarginQuoteLots,
        decimals,
      )} quote.`,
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
      detail: "Current free collateral is below the configured mandate minimum.",
    });
  }
  return alerts;
}

export function Attention({
  session,
  limits,
  margin,
}: {
  session: SessionInfo | null;
  limits: LimitsResponse | undefined;
  margin: MarginResponse | undefined;
}) {
  const alerts = buildAlerts(session, limits, margin);

  return (
    <div className="px-6 py-4">
      {!session ? (
        <p className="text-[13px] leading-5 text-muted">
          No session to evaluate. No risk state is inferred.
        </p>
      ) : alerts.length === 0 ? (
        <div className="flex items-center gap-2">
          <StatusPill tone="success" label="No alerts" />
          <p className="text-[13px] leading-5 text-muted">No alerts in the latest reading.</p>
        </div>
      ) : (
        <ul className="divide-y divide-line">
          {alerts.map((alert) => (
            <li key={alert.title} className="flex gap-3 py-3 first:pt-0 last:pb-0">
              <StatusPill
                tone={
                  alert.tone === "danger" ? "danger" : alert.tone === "warning" ? "warning" : "neutral"
                }
                label={alert.title}
                className="shrink-0 self-start"
              />
              <span className="min-w-0 text-[13px] leading-5 text-muted">{alert.detail}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
