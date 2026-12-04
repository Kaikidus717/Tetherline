import type { MarginResponse, PositionResponse, SessionInfo } from "@/lib/api";
import { formatBaseLots, formatInteger, formatQuoteLots, toBigInt } from "@/lib/format";

function Reading({
  label,
  value,
  unit,
  unavailable = false,
}: {
  label: string;
  value: string;
  unit?: string;
  unavailable?: boolean;
}) {
  return (
    <div className="min-w-0 border-t border-line px-4 py-2.5 first:border-t-0 sm:border-l sm:border-t-0 sm:first:border-l-0">
      <div className="text-[10px] text-faint">{label}</div>
      <div
        className={
          unavailable
            ? "mono mt-1 text-[13px] leading-none text-muted"
            : "mono mt-1 text-[17px] leading-none text-ink"
        }
      >
        {unavailable ? "Unavailable" : value}
        {!unavailable && unit ? (
          <span className="ml-1.5 text-[9.5px] text-faint">{unit}</span>
        ) : null}
      </div>
    </div>
  );
}

export function AccountPosture({
  session,
  margin,
  position,
}: {
  session: SessionInfo;
  margin: MarginResponse | undefined;
  position: PositionResponse | undefined;
}) {
  const decimals = session.market.quoteDecimals;
  const m = margin?.margin;
  const p = position?.position;
  const exposure = p === undefined ? null : toBigInt(p.baseLots);

  return (
    <div>
      <div className="px-4 pb-3 pt-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="text-[10px] text-faint">Free collateral</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span
                className={
                  m
                    ? "mono text-[34px] leading-none tracking-[-0.03em] text-ink"
                    : "mono text-[24px] leading-none text-muted"
                }
              >
                {m ? formatQuoteLots(m.freeCollateralQuoteLots, decimals) : "Unavailable"}
              </span>
              {m ? <span className="text-[10px] text-faint">quote</span> : null}
            </div>
            <p className="mt-1.5 text-[10.5px] leading-4 text-muted">
              {m
                ? "Available after current margin requirements."
                : "Hawkeye margin read unavailable. No value is inferred."}
            </p>
          </div>
          <div className="text-right">
            <div className="text-[10px] text-faint">Position</div>
            <div className="mono mt-1 text-[13px] text-ink">
              {p === undefined
                ? "Unavailable"
                : p.hasPositionOrOrders
                  ? `${formatBaseLots(p.baseLots)} base lots`
                  : "Flat"}
            </div>
            <div className="mt-1 text-[10px] text-faint">
              {p ? `Mark ${formatInteger(p.markPriceTicks)} ticks` : "No position read"}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 border-t border-line sm:grid-cols-4 sm:divide-x sm:divide-line">
        <Reading
          label="Initial margin"
          value={m ? formatQuoteLots(m.initialMarginQuoteLots, decimals) : "—"}
          unit="quote"
          unavailable={!m}
        />
        <Reading
          label="Maintenance margin"
          value={m ? formatQuoteLots(m.maintenanceMarginQuoteLots, decimals) : "—"}
          unit="quote"
          unavailable={!m}
        />
        <Reading
          label="Net exposure"
          value={exposure === null ? "—" : formatBaseLots((exposure < 0n ? -exposure : exposure).toString())}
          unit="base lots"
          unavailable={exposure === null}
        />
        <Reading
          label="Marginal state"
          value={
            m?.isLiquidatable
              ? "Liquidatable"
              : m
                ? "Not liquidatable"
                : "—"
          }
          unavailable={!m}
        />
      </div>

      <p className="border-t border-line px-4 py-2 text-[10px] leading-4 text-faint">
        Account equity and portfolio performance are not exposed by the sandbox. Balances are
        quote lots scaled by the market&apos;s quote decimals.
      </p>
    </div>
  );
}
