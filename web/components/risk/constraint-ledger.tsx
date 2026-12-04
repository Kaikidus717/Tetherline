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
import { isExpiredAt, remainingSlots } from "@/lib/exact";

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
  const states = buildConstraintStates(limits, margin, position);
  const exposure =
    position?.position === undefined
      ? null
      : (() => {
          const raw = toBigInt(position.position.baseLots);
          return (raw < 0n ? -raw : raw).toString();
        })();
  const remaining = remainingSlots(limits.currentSlot, mandate.expiresAtSlot);
  const expired = isExpiredAt(limits.currentSlot, mandate.expiresAtSlot) || limits.expired;

  return (
    <section className="panel" aria-labelledby="ledger-heading">
      <div className="panel-header">
        <div>
          <h2 id="ledger-heading" className="panel-title">
            Constraint map
          </h2>
          <p className="mt-0.5 text-[10.5px] text-faint">
            Every field present in the active mandate, grouped by the risk it controls
          </p>
        </div>
        <span className="mono text-[10px] text-faint">actual / configured</span>
      </div>

      <ConstraintSummary states={states} />

      <div className="xl:grid xl:grid-cols-2">
      <Group
        title="Order authority"
        note="Per-order caps and cumulative order capacity"
        className="xl:col-start-1 xl:row-start-1"
      >
        <LimitRail
          label="Order capacity"
          actual={mandate.ordersUsed}
          limit={mandate.maxOrdersTotal}
          unit="orders"
        />
        <RuleGrid
          rows={[
            {
              label: "Max order size",
              value: `${formatInteger(mandate.maxBaseLotsPerOrder)} base lots`,
              note: "Per-order cap; no current-order utilization is inferred.",
            },
            {
              label: "Order counter",
              value: `${formatInteger(mandate.ordersUsed)} / ${displayLimit(mandate.maxOrdersTotal)}`,
            },
          ]}
        />
      </Group>

      <Group
        title="Exposure and position"
        note="Current base-lot exposure against the mandate ceiling"
        className="xl:col-start-2 xl:row-start-1 xl:border-l"
      >
        <LimitRail
          label="Net exposure"
          actual={exposure}
          limit={mandate.maxNetExposureBaseLots}
          unit="base lots"
          format={formatBaseLots}
          note={
            isU64Max(mandate.maxNetExposureBaseLots)
              ? "The mandate does not configure an exposure ceiling."
              : exposure === null
                ? "Position read unavailable; exposure is not evaluated."
                : undefined
          }
        />
        <RuleGrid
          rows={
            position?.position
              ? [
                  {
                    label: "Position read",
                    value:
                      toBigInt(position.position.baseLots) === 0n
                        ? "Flat · confirmed by successful read"
                        : `${formatBaseLots(position.position.baseLots)} base lots`,
                  },
                  {
                    label: "Mark price",
                    value: `${formatInteger(position.position.markPriceTicks)} ticks`,
                  },
                ]
              : [
                  {
                    label: "Position read",
                    value: "Unavailable",
                    note: "A failed or missing read is not a confirmed flat position.",
                  },
                ]
          }
        />
      </Group>

      <Group
        title="Margin and collateral"
        note="Current Hawkeye readings against configured floors and ceilings"
        className="xl:col-start-1 xl:row-start-2"
      >
        <LimitRail
          label="Maintenance ceiling"
          actual={margin?.margin.maintenanceMarginQuoteLots ?? null}
          limit={mandate.maxMaintenanceMarginQuoteLots}
          unit="quote"
          format={(value) => formatQuoteLots(value, decimals)}
          note={
            isU64Max(mandate.maxMaintenanceMarginQuoteLots)
              ? "The mandate does not configure a maintenance ceiling."
              : !margin
                ? "Hawkeye margin read unavailable; maintenance is not evaluated."
                : undefined
          }
        />
        {mandate.minFreeCollateralQuoteLots !== "0" ? (
          <FloorRail
            label="Free collateral floor"
            actual={margin?.margin.freeCollateralQuoteLots ?? null}
            floor={mandate.minFreeCollateralQuoteLots}
            unit="quote"
            format={(value) => formatQuoteLots(value, decimals)}
            note={!margin ? "Hawkeye margin read unavailable; the floor is not evaluated." : undefined}
          />
        ) : (
          <RuleGrid
            rows={[
              {
                label: "Free collateral floor",
                value: "Disabled · no configured floor",
                note: "Unconfigured is not a protective limit.",
              },
            ]}
          />
        )}
        <FloorRail
          label="Collateral floor"
          actual={margin?.margin.collateralQuoteLots ?? null}
          floor={mandate.minCollateralQuoteLots}
          unit="quote"
          format={(value) => formatQuoteLots(value, decimals)}
          note={
            !margin
              ? "Hawkeye margin read unavailable; the floor is not evaluated."
              : "The fixture's collateral floor is a mandate minimum, not a target."
          }
        />
        <RuleGrid
          rows={[
            {
              label: "Collateral drop cap",
              value: isU64Max(mandate.maxCollateralDropQuoteLots)
                ? "No per-order cap"
                : `${formatQuoteLots(mandate.maxCollateralDropQuoteLots, decimals)} quote per order`,
              note: "Per-order cap; not a current utilization measurement.",
            },
          ]}
        />
      </Group>

      <Group
        title="Frequency and mandate lifetime"
        note="Slots and order allowance, with expiry shown as distance rather than a percentage"
        className="xl:col-start-2 xl:row-start-2 xl:border-l"
      >
        <RuleGrid
          rows={[
            { label: "Current slot", value: formatInteger(limits.currentSlot) },
            { label: "Expiry slot", value: formatInteger(mandate.expiresAtSlot) },
            {
              label: "Remaining lifetime",
              value: expired ? "Expired" : `${formatInteger(remaining.toString())} slots remaining`,
              note: "No elapsed-life percentage is calculated; the response does not include a start slot.",
            },
            {
              label: "Cooldown",
              value:
                mandate.minSlotsBetweenOrders === "0"
                  ? "0 slots · no cooldown"
                  : `${formatInteger(mandate.minSlotsBetweenOrders)} slots minimum`,
            },
            {
              label: "Remaining orders",
              value: limits.remainingOrders ?? "Not returned",
            },
          ]}
        />
      </Group>

      <Group
        title="Direction and reduction"
        note="Permission flags, not numeric utilization"
        className="xl:col-start-2 xl:row-start-3 xl:border-l"
      >
        <RuleGrid
          rows={[
            {
              label: "Reduce-only",
              value: mandate.reduceOnly
                ? "Enabled · position increases blocked"
                : "Disabled · position increases allowed",
            },
            {
              label: "Anti-flip",
              value: mandate.allowFlip ? "Allowed" : "Blocked · reversal rejected",
            },
          ]}
        />
      </Group>
      </div>

      <PriceCorridor
        minSellPriceTicks={mandate.minSellPriceTicks}
        maxBuyPriceTicks={mandate.maxBuyPriceTicks}
        markPriceTicks={position?.position?.markPriceTicks ?? null}
        defaultBidPriceTicks={session.market.defaultBidPriceTicks}
        defaultAskPriceTicks={session.market.defaultAskPriceTicks}
      />
    </section>
  );
}

function Group({
  title,
  note,
  children,
  className,
}: {
  title: string;
  note: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`break-inside-avoid border-t border-line px-4 py-3 ${className ?? ""}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[11.5px] font-medium text-ink">{title}</h3>
        <p className="max-w-[58ch] text-[10px] text-faint">{note}</p>
      </div>
      <div className="mt-1">{children}</div>
    </section>
  );
}

function RuleGrid({
  rows,
}: {
  rows: Array<{ label: string; value: string; note?: string }>;
}) {
  return (
    <dl className="mt-2 divide-y divide-line border-t border-line">
      {rows.map((row) => (
        <div
          key={row.label}
          className="grid gap-1 py-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-baseline sm:gap-4"
        >
          <dt className="text-[11px] text-muted">{row.label}</dt>
          <dd className="mono text-[11px] text-ink sm:text-right">{row.value}</dd>
          {row.note ? (
            <p className="text-[10px] leading-4 text-faint sm:col-span-2">{row.note}</p>
          ) : null}
        </div>
      ))}
    </dl>
  );
}
