import { formatInteger, toBigInt } from "@/lib/format";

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
  const span = high - low;

  if (span <= 0n) {
    return (
      <div className="px-4 py-6 text-[12px] text-muted">
        The mandate returned an empty price corridor.
      </div>
    );
  }

  const markers: Marker[] = [
    { label: "Fixture bid", value: defaultBidPriceTicks, tone: "bg-accent" },
    { label: "Fixture ask", value: defaultAskPriceTicks, tone: "bg-danger" },
  ];
  if (markPriceTicks) {
    markers.push({ label: "Mark", value: markPriceTicks, tone: "bg-blue-bright" });
  }

  const position = (value: string) => {
    const numeric = toBigInt(value);
    const bounded = numeric < low ? low : numeric > high ? high : numeric;
    return Number(((bounded - low) * 10000n) / span) / 100;
  };
  const outside = (value: string) => {
    const numeric = toBigInt(value);
    return numeric < low ? "below corridor" : numeric > high ? "above corridor" : null;
  };

  return (
    <div className="px-4 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="text-[11.5px] font-medium text-ink">Price corridor</h3>
          <p className="mt-0.5 text-[10px] leading-4 text-faint">
            Mandate sell floor and buy ceiling, with the fixture&apos;s default prices and the
            current Hawkeye mark in ticks. These are not live market quotes.
          </p>
        </div>
        <span className="mono text-[10px] text-faint">ticks</span>
      </div>

      <div className="mt-3">
        <div className="flex justify-between text-[10px] text-muted">
          <span className="mono">sell ≥ {formatInteger(minSellPriceTicks)}</span>
          <span className="mono">buy ≤ {formatInteger(maxBuyPriceTicks)}</span>
        </div>
        <div className="relative mt-1.5 h-8 border border-line bg-raised">
          <div className="absolute inset-y-0 left-0 right-0 bg-accent/[0.06]" aria-hidden="true" />
          <span className="absolute inset-y-0 left-0 w-px bg-accent/60" aria-hidden="true" />
          <span className="absolute inset-y-0 right-0 w-px bg-accent/60" aria-hidden="true" />
          {markers.map((marker) => {
            const left = position(marker.value);
            const out = outside(marker.value);
            return (
              <span
                key={marker.label}
                className="absolute inset-y-0 w-px"
                style={{ left: `${left}%` }}
                title={`${marker.label} ${formatInteger(marker.value)} ticks${out ? ` · ${out}` : ""}`}
              >
                <span className={`absolute inset-0 ${marker.tone}`} aria-hidden="true" />
              </span>
            );
          })}
        </div>
        <div className="mt-2 grid gap-1 sm:grid-cols-3">
          {markers.map((marker) => {
            const out = outside(marker.value);
            return (
              <div key={marker.label} className="flex items-baseline justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[10px] text-muted">
                  <span className={`h-1.5 w-1.5 ${marker.tone}`} aria-hidden="true" />
                  {marker.label}
                </span>
                <span className={`mono text-[10.5px] ${out ? "text-warning" : "text-ink"}`}>
                  {formatInteger(marker.value)}
                  {out ? ` · ${out}` : ""}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
