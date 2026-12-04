import Link from "next/link";

import type { LimitsResponse, MarginResponse, SessionInfo } from "@/lib/api";
import { formatQuoteLots, isU64Max, toBigInt } from "@/lib/format";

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
    <div className="px-4 py-2">
      {!session ? (
        <p className="py-2 text-[11px] leading-5 text-muted">
          No session to evaluate. No risk state is inferred.
        </p>
      ) : alerts.length === 0 ? (
        <div className="flex items-start gap-2 py-2">
          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 bg-accent" aria-hidden="true" />
          <p className="text-[11px] leading-5 text-muted">
            No active alert in the current sandbox reading. This is not a safety guarantee; the
            on-chain mandate remains the authority.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {alerts.map((alert) => (
            <li key={alert.title} className="flex gap-2.5 py-2.5">
              <span
                className={
                  alert.tone === "danger"
                    ? "mt-1.5 h-1.5 w-1.5 shrink-0 bg-danger"
                    : alert.tone === "warning"
                      ? "mt-1.5 h-1.5 w-1.5 shrink-0 bg-warning"
                      : "mt-1.5 h-1.5 w-1.5 shrink-0 bg-faint"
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
      <p className="mt-2 text-[10px] leading-4 text-faint">
        Alerts reflect only the current returned sandbox state.{" "}
        <Link href="/infrastructure" className="text-muted hover:text-ink">
          Environment and provenance
        </Link>
        .
      </p>
    </div>
  );
}
