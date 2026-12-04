import type { LimitsResponse, MarginResponse, PositionResponse, SessionInfo } from "@/lib/api";
import {
  formatBaseLots,
  formatInteger,
  formatQuoteLots,
  formatQuoteLotsSigned,
  isU64Max,
  toBigInt,
} from "@/lib/format";

function Row({ label, value }: { label: string; value: string }) {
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
  const exposure =
    p === undefined
      ? null
      : (() => {
          const raw = toBigInt(p.baseLots);
          return raw < 0n ? -raw : raw;
        })();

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
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[10px] text-faint">Liquidatable</div>
            <div
              className={
                m?.isLiquidatable
                  ? "mt-0.5 text-[18px] font-semibold text-danger"
                  : "mt-0.5 text-[18px] font-semibold text-ink"
              }
            >
              {m ? (m.isLiquidatable ? "Yes" : "No") : "Unavailable"}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] text-faint">Free collateral</div>
            <div className="mono mt-0.5 text-[18px] leading-none text-ink">
              {m ? formatQuoteLots(m.freeCollateralQuoteLots, decimals) : "Unavailable"}
            </div>
            {m ? <div className="mt-0.5 text-[9.5px] text-faint">quote</div> : null}
          </div>
        </div>

        {!m ? (
          <p className="mt-2 text-[11px] leading-5 text-muted">
            Hawkeye margin read unavailable. No liquidatable or risk state is inferred.
          </p>
        ) : (
          <dl className="mt-2 divide-y divide-line border-t border-line">
            <Row
              label="Maintenance margin"
              value={`${formatQuoteLots(m.maintenanceMarginQuoteLots, decimals)} quote`}
            />
            <Row
              label="Net exposure"
              value={
                exposure === null
                  ? "Position read unavailable"
                  : `${formatBaseLots(exposure.toString())} base lots`
              }
            />
            <Row
              label="Collateral"
              value={`${formatQuoteLots(m.collateralQuoteLots, decimals)} quote`}
            />
          </dl>
        )}
      </div>

      <div className="border-b border-line px-4 py-3">
        <h3 className="text-[11px] font-medium text-ink">Position</h3>
        {p ? (
          <>
            <dl className="mt-1 divide-y divide-line">
              <Row label="Base lots" value={formatBaseLots(p.baseLots)} />
              <Row label="Mark price" value={`${formatInteger(p.markPriceTicks)} ticks`} />
              <Row
                label="Unrealized PnL"
                value={formatQuoteLotsSigned(p.discountedUnrealizedPnlQuoteLots, decimals)}
              />
            </dl>
            <details className="mt-1.5">
              <summary className="cursor-pointer text-[10px] text-muted hover:text-ink">
                Secondary position fields
              </summary>
              <dl className="mt-1 divide-y divide-line">
                <Row
                  label="Entry price"
                  value={`${formatInteger(p.entryPriceQuoteLotsPerBaseLot)} raw quote/base`}
                />
                <Row
                  label="Position value"
                  value={`${formatQuoteLots(p.positionValueQuoteLots, decimals)} quote`}
                />
                <Row label="Risk state / tier" value={`${p.riskState} / ${p.riskTier}`} />
                <Row
                  label="Has position or orders"
                  value={p.hasPositionOrOrders ? "Yes" : "No"}
                />
              </dl>
            </details>
          </>
        ) : (
          <p className="mt-1 text-[11px] leading-5 text-muted">
            Position read unavailable. This is not a confirmed flat position.
          </p>
        )}
        <p className="mt-2 text-[10px] leading-4 text-faint">
          The sandbox exposes no liquidation price. Entry price is in its raw on-chain unit, not
          converted to a market quote.
        </p>
      </div>

      <div className="border-b border-line px-4 py-3">
        <details>
          <summary className="cursor-pointer text-[10.5px] text-muted hover:text-ink">
            Secondary margin fields
          </summary>
          {m ? (
            <dl className="mt-1 divide-y divide-line">
              <Row
                label="Initial margin"
                value={`${formatQuoteLots(m.initialMarginQuoteLots, decimals)} quote`}
              />
              <Row
                label="Unrealized PnL"
                value={formatQuoteLotsSigned(m.discountedUnrealizedPnlQuoteLots, decimals)}
              />
              <Row label="Position count" value={String(m.positionCount)} />
              <Row label="Risk state / tier" value={`${m.riskState} / ${m.riskTier}`} />
            </dl>
          ) : (
            <p className="mt-1 text-[11px] text-muted">Margin read unavailable.</p>
          )}
        </details>
      </div>

      <div className="px-4 py-3">
        <h3 className="text-[11px] font-medium text-ink">Active alerts</h3>
        {alerts.length === 0 ? (
          <p className="mt-1 text-[11px] leading-5 text-muted">
            No active alert in the current sandbox reading. This is not a safety guarantee or a
            claim that no risk exists.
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
