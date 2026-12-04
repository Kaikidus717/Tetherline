import Link from "next/link";

import { BulletBars } from "@/components/charts/bullet-bars";
import { Donut } from "@/components/charts/donut";
import { EnforcementDiagram } from "@/components/charts/enforcement-diagram";
import { FloorBars } from "@/components/charts/floor-bars";
import { KpiTile } from "@/components/shared/kpi-tile";
import type {
  LimitsResponse,
  MarginResponse,
  PositionResponse,
  SessionInfo,
} from "@/lib/api";
import {
  displayLimit,
  formatBaseLots,
  formatInteger,
  formatQuoteLots,
  ratioPercent,
  shortRef,
  toBigInt,
} from "@/lib/format";

import { Attention } from "./attention";
import { ExecutionTape } from "./execution-tape";
import { MandateEnvelope } from "./mandate-envelope";
import { MarginPanel } from "./margin-panel";

export function SessionOverview({
  session,
  label,
  limits,
  margin,
  position,
}: {
  session: SessionInfo;
  label: string | null;
  limits: LimitsResponse | undefined;
  margin: MarginResponse | undefined;
  position: PositionResponse | undefined;
}) {
  const mandate = limits?.mandate;
  const decimals = session.market.quoteDecimals;
  const free = margin?.margin.freeCollateralQuoteLots ?? null;
  const collateral = margin?.margin.collateralQuoteLots ?? null;
  const exposure =
    position?.position === undefined
      ? null
      : (() => {
          const raw = toBigInt(position.position.baseLots);
          return (raw < 0n ? -raw : raw).toString();
        })();
  const ordersLeft = limits?.remainingOrders ?? null;
  const agentState = limits?.expired
    ? { label: "Expired", tone: "danger" as const }
    : limits?.paused
      ? { label: "Paused", tone: "warning" as const }
      : { label: "Active", tone: "success" as const };
  const initialShare =
    margin && collateral && toBigInt(collateral) > 0n
      ? ratioPercent(margin.margin.initialMarginQuoteLots, collateral)
      : null;

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[12px] text-faint">
        <span>
          Session <span className="mono text-ink">{label ?? "—"}</span>
        </span>
        <span>
          Market <span className="mono text-ink">{session.market.symbol}-PERP</span>
        </span>
        <span>
          Agent{" "}
          <span className="mono text-ink" title={session.agent}>
            {shortRef(session.agent, 6, 4)}
          </span>
        </span>
        <span>
          Mandate{" "}
          <span className="mono text-ink" title={session.mandate}>
            {shortRef(session.mandate, 6, 4)}
          </span>
        </span>
        <span>
          Preset{" "}
          <span className={session.preset === "risk_breach" ? "text-danger" : "text-ink"}>
            {session.preset === "risk_breach" ? "Risk breach" : "Normal"}
          </span>
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile
          label="Free collateral"
          value={free === null ? "—" : formatQuoteLots(free, decimals)}
          unit="quote"
          context="Available after current margin requirements."
        />
        <KpiTile
          label="Position"
          value={exposure === null ? "—" : formatBaseLots(exposure)}
          unit="base lots"
          context={position ? "Confirmed by a successful read." : "Position read unavailable."}
        />
        <KpiTile
          label="Orders left"
          value={ordersLeft ?? "—"}
          unit="orders"
          context={
            mandate
              ? `${formatInteger(mandate.ordersUsed)} of ${displayLimit(mandate.maxOrdersTotal)} used`
              : "Mandate not read yet."
          }
        />
        <KpiTile
          label="Agent status"
          value={agentState.label}
          tone={agentState.tone}
          context={limits ? "Latest mandate read." : "Syncing with the sandbox."}
        />
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-12">
        <section className="panel xl:col-span-8" aria-labelledby="risk-posture-heading">
          <div className="panel-header">
            <div>
              <h2 id="risk-posture-heading" className="panel-title">
                Account risk
              </h2>
              <p className="mt-0.5 text-[12px] text-faint">
                Initial margin share, limit usage and configured floors
              </p>
            </div>
            <Link href="/risk" className="text-[13px] text-muted hover:text-ink">
              All limits
            </Link>
          </div>
          <div className="grid gap-6 p-6 lg:grid-cols-[240px_minmax(0,1fr)]">
            <div>
              <h3 className="text-[12px] font-medium text-muted">Initial margin vs collateral</h3>
              <div className="mt-3">
                <Donut
                  ariaLabel={
                    initialShare === null
                      ? "Initial margin share unavailable"
                      : `Initial margin is ${initialShare.toFixed(1)} percent of collateral`
                  }
                  centerLabel="of collateral"
                  centerValue={initialShare === null ? "—" : `${initialShare.toFixed(1)}%`}
                  segments={
                    initialShare === null
                      ? []
                      : [
                          {
                            label: "Initial margin",
                            value: Math.min(100, initialShare),
                            color: "rgb(var(--accent-rgb))",
                          },
                          {
                            label: "Remaining collateral",
                            value: Math.max(0, 100 - Math.min(100, initialShare)),
                            color: "rgb(var(--elevated-rgb))",
                          },
                        ]
                  }
                />
              </div>
            </div>
            <div>
              <h3 className="text-[12px] font-medium text-muted">Limits</h3>
              {mandate ? (
                <BulletBars
                  rows={[
                    {
                      label: "Order capacity",
                      actual: mandate.ordersUsed,
                      limit: mandate.maxOrdersTotal,
                      unit: "orders",
                    },
                    {
                      label: "Net exposure",
                      actual: exposure,
                      limit: mandate.maxNetExposureBaseLots,
                      unit: "base lots",
                      format: formatBaseLots,
                    },
                    {
                      label: "Maintenance margin",
                      actual: margin?.margin.maintenanceMarginQuoteLots ?? null,
                      limit: mandate.maxMaintenanceMarginQuoteLots,
                      unit: "quote",
                      format: (value) => formatQuoteLots(value, decimals),
                    },
                  ]}
                />
              ) : (
                <p className="mt-2 text-[13px] text-muted">
                  Limits appear after the mandate is read.
                </p>
              )}
            </div>
          </div>
        </section>

        <div className="space-y-4 xl:col-span-4">
          <section className="panel" aria-labelledby="alerts-heading">
            <div className="panel-header">
              <h2 id="alerts-heading" className="panel-title">
                Alerts
              </h2>
              <span className="text-[12px] text-faint">Current reading</span>
            </div>
            <Attention session={session} limits={limits} margin={margin} />
          </section>

          <section className="panel" aria-labelledby="authority-envelope-heading">
            <div className="panel-header">
              <h2 id="authority-envelope-heading" className="panel-title">
                Agent limits
              </h2>
              <span className="text-[12px] text-faint">{label ?? "Session"}</span>
            </div>
            <MandateEnvelope session={session} limits={limits} />
          </section>
        </div>
      </div>

      {mandate ? (
        <section className="panel" aria-labelledby="floors-heading">
          <div className="panel-header">
            <h2 id="floors-heading" className="panel-title">
              Floors
            </h2>
            <span className="text-[12px] text-faint">Current reading against minimums</span>
          </div>
          <div className="px-6">
            <FloorBars
              rows={[
                {
                  label: "Free collateral",
                  actual: free,
                  floor: mandate.minFreeCollateralQuoteLots,
                  unit: "quote",
                  format: (value) => formatQuoteLots(value, decimals),
                },
                {
                  label: "Collateral",
                  actual: collateral,
                  floor: mandate.minCollateralQuoteLots,
                  unit: "quote",
                  format: (value) => formatQuoteLots(value, decimals),
                },
              ]}
            />
          </div>
        </section>
      ) : null}

      <section className="panel" aria-labelledby="margin-heading">
        <div className="panel-header">
          <div>
            <h2 id="margin-heading" className="panel-title">
              Margin reads this session
            </h2>
            <p className="mt-0.5 text-[12px] text-faint">
              Successive real reads, not historical performance
            </p>
          </div>
          <span className="text-[12px] text-faint">Session-local</span>
        </div>
        <MarginPanel session={session} margin={margin} />
      </section>

      <EnforcementDiagram />

      <section className="panel min-w-0" aria-labelledby="activity-heading">
        <div className="panel-header">
          <div>
            <h2 id="activity-heading" className="panel-title">
              Recent activity
            </h2>
            <p className="mt-0.5 text-[12px] text-faint">Cleared on reload</p>
          </div>
          <Link href="/history" className="text-[13px] text-muted hover:text-ink">
            View all
          </Link>
        </div>
        <ExecutionTape />
      </section>
    </>
  );
}
