"use client";

import type { UseFormReturn } from "react-hook-form";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { SessionInfo, Side } from "@/lib/api";
import type { OrderFormValues } from "@/lib/order-form";
import { formatInteger } from "@/lib/format";
import { cn } from "@/lib/utils";

const sides: Array<{ value: Side; label: string; hint: string }> = [
  { value: "bid", label: "Buy", hint: "Bid" },
  { value: "ask", label: "Sell", hint: "Ask" },
];

export function TicketFields({
  form,
  session,
  maxLots,
  side,
  onSideChange,
}: {
  form: UseFormReturn<OrderFormValues>;
  session: SessionInfo | null;
  maxLots: string | undefined;
  side: Side;
  onSideChange: (side: Side) => void;
}) {
  const errors = form.formState.errors;

  return (
    <>
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[10px] text-faint">Market</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-[14px] font-medium text-ink">
              {session ? `${session.market.symbol}-PERP` : "No market"}
            </span>
            <span className="mono text-[10px] text-faint">
              asset {session?.market.assetId ?? "—"}
            </span>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-[10px] text-faint">Max order</div>
          <div className="mono mt-1 text-[12px] text-ink">
            {maxLots ? `${formatInteger(maxLots)} lots` : "—"}
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label>Side</Label>
        <div className="grid grid-cols-2 gap-1.5">
          {sides.map((item) => {
            const active = side === item.value;
            return (
              <button
                key={item.value}
                type="button"
                aria-pressed={active}
                onClick={() => onSideChange(item.value)}
                className={cn(
                  "flex h-11 flex-col items-center justify-center rounded-[3px] border text-[12px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                  active && item.value === "bid" && "border-accent/60 bg-accent/10 text-accent",
                  active && item.value === "ask" && "border-danger/50 bg-danger/10 text-danger",
                  !active &&
                    "border-line bg-raised text-muted hover:border-line-strong hover:text-ink",
                )}
              >
                <span>{item.label}</span>
                <span className="text-[9px] font-normal text-faint">{item.hint}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="num-base-lots">Quantity · base lots</Label>
          <Input
            id="num-base-lots"
            inputMode="numeric"
            autoComplete="off"
            className="mono"
            aria-invalid={Boolean(errors.numBaseLots)}
            {...form.register("numBaseLots")}
          />
          {errors.numBaseLots ? (
            <p className="text-[10px] text-danger" role="alert">
              {errors.numBaseLots.message}
            </p>
          ) : (
            <p className="text-[10px] text-faint">Whole lots only.</p>
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="price-in-ticks">Limit price · ticks</Label>
          <Input
            id="price-in-ticks"
            inputMode="numeric"
            autoComplete="off"
            className="mono"
            aria-invalid={Boolean(errors.priceInTicks)}
            {...form.register("priceInTicks")}
          />
          {errors.priceInTicks ? (
            <p className="text-[10px] text-danger" role="alert">
              {errors.priceInTicks.message}
            </p>
          ) : (
            <p className="text-[10px] text-faint">
              Bid {session?.market.defaultBidPriceTicks ?? "—"} · ask{" "}
              {session?.market.defaultAskPriceTicks ?? "—"}
            </p>
          )}
        </div>
      </div>
    </>
  );
}
