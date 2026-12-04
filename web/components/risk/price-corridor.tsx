import { formatInteger, toBigInt } from "@/lib/format";
import { cn } from "@/lib/utils";

interface Marker {
  label: string;
  value: string;
  tone: string;
}

export function PriceCorridor({
  minSellPriceTicks,
  maxBuyPriceTicks,
  markPriceTicks,
  defaultBidPriceTicks,
  defaultAskPriceTicks,
}: {
  minSellPriceTicks: string;
  maxBuyPriceTicks: string;
  markPriceTicks: string | null;
  defaultBidPriceTicks: string;
  defaultAskPriceTicks: string;
}) {
  const low = toBigInt(minSellPriceTicks);
  const high = toBigInt(maxBuyPriceTicks);
  const mandateSpan = high - low;

  if (mandateSpan <= 0n) {
    return (
      <div className="border-t border-line px-4 py-5 text-[12px] text-muted">
        The mandate returned an empty price corridor.
      </div>
    );
  }

  const markers: Marker[] = [
    { label: "Fixture bid", value: defaultBidPriceTicks, tone: "bg-accent" },
    { label: "Fixture ask", value: defaultAskPriceTicks, tone: "bg-danger" },
  ];
  if (markPriceTicks) {
    markers.push({ label: "Sandbox mark", value: markPriceTicks, tone: "bg-blue-bright" });
  }

  const values = [low, high, ...markers.map((marker) => toBigInt(marker.value))];
  const rawMin = values.reduce((min, value) => (value < min ? value : min), values[0]);
  const rawMax = values.reduce((max, value) => (value > max ? value : max), values[0]);
  const rawSpan = rawMax - rawMin;
  const pad = rawSpan > 0n ? rawSpan / 20n : 1n;
  const scaleMin = rawMin - pad;
  const scaleMax = rawMax + pad;
  const scaleSpan = scaleMax - scaleMin;

  const position = (value: bigint) =>
    Number(((value - scaleMin) * 10000n) / scaleSpan) / 100;

  const outside = (value: string) => {
    const numeric = toBigInt(value);
    if (numeric < low) return { text: "below mandate floor", distance: low - numeric, tone: "text-warning" };
    if (numeric > high) return { text: "above mandate ceiling", distance: numeric - high, tone: "text-warning" };
    return null;
  };

  return (
    <section className="border-t border-line px-4 py-3" aria-labelledby="corridor-heading">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 id="corridor-heading" className="text-[11.5px] font-medium text-ink">
            Price protection corridor
          </h3>
          <p className="mt-0.5 max-w-[72ch] text-[10px] leading-4 text-faint">
            Shaded band: permitted mandate corridor. Fixture bid/ask and the current sandbox mark
            are plotted on one scale; they are not live market quotes.
          </p>
        </div>
        <span className="mono text-[10px] text-faint">ticks</span>
      </div>

      <div className="mt-3">
        <div className="flex justify-between text-[10px] text-muted">
          <span className="mono">sell ≥ {formatInteger(minSellPriceTicks)}</span>
          <span className="mono">buy ≤ {formatInteger(maxBuyPriceTicks)}</span>
        </div>
        <div className="relative mt-1.5 h-4 border border-line bg-raised" aria-hidden="true">
          <div
            className="absolute inset-y-0 bg-accent/[0.08]"
            style={{
              left: `${position(low)}%`,
              width: `${position(high) - position(low)}%`,
            }}
          />
          <span
            className="absolute inset-y-0 w-px bg-accent/60"
            style={{ left: `${position(low)}%` }}
          />
          <span
            className="absolute inset-y-0 w-px bg-accent/60"
            style={{ left: `${position(high)}%` }}
          />
          {markers.map((marker) => {
            const numeric = toBigInt(marker.value);
            const out = outside(marker.value);
            return (
              <span
                key={marker.label}
                className="absolute inset-y-0 w-px"
                style={{ left: `${position(numeric)}%` }}
                title={`${marker.label} ${formatInteger(marker.value)} ticks${
                  out ? ` · ${out.text} by ${formatInteger(out.distance.toString())} ticks` : ""
                }`}
              >
                <span className={cn("absolute inset-0", marker.tone)} />
                {out ? (
                  <span
                    className={cn(
                      "absolute -top-1 h-1.5 w-1.5 -translate-x-1/2 rotate-45",
                      marker.tone,
                    )}
                  />
                ) : null}
              </span>
            );
          })}
        </div>

        <div className="mt-2 grid gap-1.5 sm:grid-cols-3">
          {markers.map((marker) => {
            const out = outside(marker.value);
            return (
              <div key={marker.label} className="min-w-0">
                <div className="flex items-center gap-1.5 text-[10px] text-muted">
                  <span className={cn("h-1.5 w-1.5 shrink-0", marker.tone)} aria-hidden="true" />
                  {marker.label}
                </div>
                <div className="mono mt-0.5 text-[10.5px] text-ink">
                  {formatInteger(marker.value)}
                  {out ? (
                    <span className={cn("ml-1.5", out.tone)}>
                      {out.text} by {formatInteger(out.distance.toString())}
                    </span>
                  ) : (
                    <span className="ml-1.5 text-faint">inside corridor</span>
                  )}
                </div>
              </div>
            );
          })}
          {markPriceTicks === null ? (
            <div className="min-w-0">
              <div className="text-[10px] text-muted">Sandbox mark</div>
              <div className="mt-0.5 text-[10.5px] text-faint">Unavailable</div>
            </div>
          ) : null}
        </div>
        <p className="mt-2 text-[10px] leading-4 text-faint">
          Off-corridor values are plotted at their actual position, not clamped to the boundary.
          A diamond marks a value outside the permitted band.
        </p>
      </div>
    </section>
  );
}
