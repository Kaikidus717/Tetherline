import { FloorRail } from "@/components/shared/floor-rail";
import { LimitRail } from "@/components/shared/limit-rail";
import type { LimitsResponse, MarginResponse, PositionResponse, SessionInfo } from "@/lib/api";
import {
  displayLimit,
  formatBaseLots,
  formatInteger,
  formatQuoteLots,
  isU64Max,
  toBigInt,
} from "@/lib/format";

import { ConstraintSummary, buildConstraintStates } from "./constraint-summary";
import { PriceCorridor } from "./price-corridor";

export function ConstraintLedger({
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
  const mandate = limits.mandate;
  const decimals = session.market.quoteDecimals;
  const rawExposure = position?.position ? toBigInt(position.position.baseLots) : 0n;
  const exposure = (rawExposure < 0n ? -rawExposure : rawExposure).toString();
  const states = buildConstraintStates(limits, margin, position);

  return (
    <section className="panel" aria-labelledby="ledger-heading">
      <div className="panel-header">
        <div>
          <h2 id="ledger-heading" className="panel-title">
            Constraint ledger
          </h2>
          <p className="mt-0.5 text-[10.5px] text-faint">
            Every constraint present in the active mandate
          </p>
        </div>
        <span className="mono text-[10px] text-faint">actual / configured</span>
      </div>

      <ConstraintSummary states={states} />

      <div className="grid xl:grid-cols-2 xl:divide-x xl:divide-line">
        <div className="px-4">
          <h3 className="pt-3 text-[10px] font-medium text-faint">Order authority</h3>
          <LimitRail
            label="Order capacity"
            actual={mandate.ordersUsed}
            limit={mandate.maxOrdersTotal}
            unit="orders"
          />
          <LimitRail
            label="Mandate life"
            actual={limits.currentSlot}
            limit={mandate.expiresAtSlot}
            unit="slots"
            note="Current slot against the mandate expiry slot returned by the sandbox."
          />
          <div className="divide-y divide-line border-t border-line">
            <ValueRow
              label="Max order size"
              value={`${formatInteger(mandate.maxBaseLotsPerOrder)} base lots`}
            />
            <ValueRow
              label="Cooldown"
              value={
                mandate.minSlotsBetweenOrders === "0"
                  ? "No cooldown"
                  : `${formatInteger(mandate.minSlotsBetweenOrders)} slots`
              }
            />
            <ValueRow
              label="Reduce-only"
              value={
                mandate.reduceOnly ? "Enabled · increases blocked" : "Disabled · increases allowed"
              }
              tone={mandate.reduceOnly ? "text-ink" : "text-muted"}
            />
            <ValueRow
              label="Anti-flip"
              value={
                mandate.allowFlip ? "Flip permitted" : "Flip blocked · reversal rejected"
              }
              tone={mandate.allowFlip ? "text-muted" : "text-ink"}
            />
          </div>
        </div>

        <div className="border-t border-line px-4 xl:border-t-0">
          <h3 className="pt-3 text-[10px] font-medium text-faint">Exposure and margin</h3>
          <LimitRail
            label="Net exposure"
            actual={exposure}
            limit={mandate.maxNetExposureBaseLots}
            unit="base lots"
            format={formatBaseLots}
            note={
              isU64Max(mandate.maxNetExposureBaseLots)
                ? "The mandate does not configure an exposure ceiling."
                : undefined
            }
          />
          <LimitRail
            label="Maintenance ceiling"
            actual={margin?.margin.maintenanceMarginQuoteLots ?? "0"}
            limit={mandate.maxMaintenanceMarginQuoteLots}
            unit="quote"
            format={(value) => formatQuoteLots(value, decimals)}
            note={
              isU64Max(mandate.maxMaintenanceMarginQuoteLots)
                ? "The mandate does not configure a maintenance ceiling."
                : undefined
            }
          />
          {mandate.minFreeCollateralQuoteLots !== "0" ? (
            <FloorRail
              label="Free collateral floor"
              actual={margin?.margin.freeCollateralQuoteLots ?? "0"}
              floor={mandate.minFreeCollateralQuoteLots}
              unit="quote"
              format={(value) => formatQuoteLots(value, decimals)}
            />
          ) : null}
          {mandate.minCollateralQuoteLots !== "0" ? (
            <FloorRail
              label="Collateral floor"
              actual={margin?.margin.collateralQuoteLots ?? "0"}
              floor={mandate.minCollateralQuoteLots}
              unit="quote"
              format={(value) => formatQuoteLots(value, decimals)}
            />
          ) : null}
          <div className="divide-y divide-line border-t border-line">
            <ValueRow
              label="Collateral drop cap"
              value={
                isU64Max(mandate.maxCollateralDropQuoteLots)
                  ? "No per-order cap"
                  : `${formatQuoteLots(mandate.maxCollateralDropQuoteLots, decimals)} quote per order`
              }
            />
            <ValueRow
              label="Remaining orders"
              value={limits.remainingOrders ?? "No configured cap"}
            />
            <ValueRow label="Expiry slot" value={formatInteger(mandate.expiresAtSlot)} />
            <ValueRow
              label="Order counter"
              value={`${formatInteger(mandate.ordersUsed)} / ${displayLimit(mandate.maxOrdersTotal)}`}
            />
          </div>
        </div>
      </div>

      <div className="border-t border-line">
        <PriceCorridor
          minSellPriceTicks={mandate.minSellPriceTicks}
          maxBuyPriceTicks={mandate.maxBuyPriceTicks}
          markPriceTicks={position?.position?.markPriceTicks ?? null}
          defaultBidPriceTicks={session.market.defaultBidPriceTicks}
          defaultAskPriceTicks={session.market.defaultAskPriceTicks}
        />
      </div>

      <p className="border-t border-line px-4 py-2.5 text-[10px] leading-4 text-faint">
        This ledger is read-only. The sandbox API has no update-mandate endpoint, so no editable
        configuration is presented. Pause, resume and close call the real owner paths.
      </p>
    </section>
  );
}

function ValueRow({
  label,
  value,
  tone = "text-ink",
}: {
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <span className="text-[11px] text-muted">{label}</span>
      <span className={`mono text-right text-[11px] ${tone}`}>{value}</span>
    </div>
  );
}
