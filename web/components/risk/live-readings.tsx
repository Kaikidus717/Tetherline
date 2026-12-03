import type { LimitsResponse, MarginResponse, PositionResponse, SessionInfo } from "@/lib/api";
import {
  formatBaseLots,
  formatInteger,
  formatQuoteLots,
  formatQuoteLotsSigned,
  isU64Max,
  toBigInt,
} from "@/lib/format";

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <dt className="text-[10.5px] text-muted">{label}</dt>
      <dd className="mono text-right text-[10.5px] text-ink">{value}</dd>
    </div>
  );
}

export function LiveReadings({
  session,
  limits,
  margin,
  position,
}: {
  session: SessionInfo;
  limits: LimitsResponse;
  margin: MarginResponse | undefined;
  position: PositionResponse | undefined;
}) {
  const decimals = session.market.quoteDecimals;
  const m = margin?.margin;
  const p = position?.position;

  const alerts: string[] = [];
  if (limits.expired) alerts.push("The mandate is expired; guarded orders are refused.");
  else if (limits.paused) alerts.push("The mandate is paused; guarded orders are refused.");
  if (limits.remainingOrders === "0") alerts.push("The order allowance is exhausted.");
  if (m?.isLiquidatable) alerts.push("Hawkeye reports the position is liquidatable.");
  if (
    m &&
    !isU64Max(limits.mandate.maxMaintenanceMarginQuoteLots) &&
    toBigInt(m.maintenanceMarginQuoteLots) >
      toBigInt(limits.mandate.maxMaintenanceMarginQuoteLots)
  ) {
    alerts.push("Maintenance is above the configured mandate ceiling.");
  }
  if (
    m &&
    toBigInt(limits.mandate.minFreeCollateralQuoteLots) > 0n &&
    toBigInt(m.freeCollateralQuoteLots) <
      toBigInt(limits.mandate.minFreeCollateralQuoteLots)
  ) {
    alerts.push("Free collateral is below the mandate floor.");
  }

  return (
    <div>
      <div className="border-b border-line px-4 py-3">
        <h3 className="text-[11px] font-medium text-ink">Hawkeye account view</h3>
        {m ? (
          <dl className="mt-1 divide-y divide-line">
            <Field label="Collateral" value={formatQuoteLots(m.collateralQuoteLots, decimals)} />
            <Field
              label="Free collateral"
              value={formatQuoteLots(m.freeCollateralQuoteLots, decimals)}
            />
            <Field
              label="Initial margin"
              value={formatQuoteLots(m.initialMarginQuoteLots, decimals)}
            />
            <Field
              label="Maintenance margin"
              value={formatQuoteLots(m.maintenanceMarginQuoteLots, decimals)}
            />
            <Field
              label="Unrealized PnL"
              value={formatQuoteLotsSigned(m.discountedUnrealizedPnlQuoteLots, decimals)}
            />
            <Field label="Positions" value={String(m.positionCount)} />
            <Field label="Liquidatable" value={m.isLiquidatable ? "Yes" : "No"} />
            <Field label="Risk state / tier" value={`${m.riskState} / ${m.riskTier}`} />
          </dl>
        ) : (
          <p className="mt-1 text-[11px] text-muted">Margin read unavailable.</p>
        )}
      </div>

      <div className="border-b border-line px-4 py-3">
        <h3 className="text-[11px] font-medium text-ink">Position</h3>
        {p ? (
          <dl className="mt-1 divide-y divide-line">
            <Field label="Base lots" value={formatBaseLots(p.baseLots)} />
            <Field label="Mark price" value={`${formatInteger(p.markPriceTicks)} ticks`} />
            <Field
              label="Entry price"
              value={`${formatInteger(p.entryPriceQuoteLotsPerBaseLot)} raw quote/base`}
            />
            <Field
              label="Position value"
              value={formatQuoteLots(p.positionValueQuoteLots, decimals)}
            />
            <Field
              label="Unrealized PnL"
              value={formatQuoteLotsSigned(p.discountedUnrealizedPnlQuoteLots, decimals)}
            />
            <Field
              label="Has position or orders"
              value={p.hasPositionOrOrders ? "Yes" : "No"}
            />
          </dl>
        ) : (
          <p className="mt-1 text-[11px] text-muted">Position read unavailable.</p>
        )}
        <p className="mt-2 text-[10px] leading-4 text-faint">
          The sandbox exposes no liquidation price. Entry price is shown in its raw on-chain unit,
          not converted to a market quote.
        </p>
      </div>

      <div className="px-4 py-3">
        <h3 className="text-[11px] font-medium text-ink">Active alerts</h3>
        {alerts.length === 0 ? (
          <p className="mt-1 text-[11px] leading-5 text-muted">
            No active alert in the returned state. This is not a safety guarantee.
          </p>
        ) : (
          <ul className="mt-1.5 space-y-1.5">
            {alerts.map((alert) => (
              <li key={alert} className="flex gap-2 text-[11px] leading-5 text-ink">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 bg-warning" aria-hidden="true" />
                {alert}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
