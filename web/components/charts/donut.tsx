export interface DonutSegment {
  label: string;
  value: number;
  /** Any CSS color, e.g. "rgb(var(--success-rgb))". */
  color: string;
}

/**
 * Part-of-whole donut for five slices or fewer. Values arrive as bounded
 * numbers already derived from exact strings by the caller. A zero total is
 * drawn as a neutral ring, never as a full circle.
 */
export function Donut({
  segments,
  centerLabel,
  centerValue,
  ariaLabel,
  size = 168,
  thickness = 20,
}: {
  segments: DonutSegment[];
  centerLabel: string;
  centerValue: string;
  ariaLabel: string;
  size?: number;
  thickness?: number;
}) {
  const total = segments.reduce((sum, segment) => sum + Math.max(0, segment.value), 0);
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="flex flex-wrap items-center gap-6">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} role="img" aria-label={ariaLabel}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="rgb(var(--raised-rgb))"
            strokeWidth={thickness}
          />
          {total > 0
            ? segments.map((segment) => {
                const length = (Math.max(0, segment.value) / total) * circumference;
                const dashOffset = -offset;
                offset += length;
                if (length <= 0) return null;
                return (
                  <circle
                    key={segment.label}
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke={segment.color}
                    strokeWidth={thickness}
                    strokeDasharray={`${length} ${circumference - length}`}
                    strokeDashoffset={dashOffset}
                    transform={`rotate(-90 ${size / 2} ${size / 2})`}
                  />
                );
              })
            : null}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[12px] text-faint">{centerLabel}</span>
          <span className="tnum text-[20px] font-semibold leading-6 text-ink">{centerValue}</span>
        </div>
      </div>
      <ul className="min-w-0 flex-1 space-y-2">
        {segments.map((segment) => (
          <li key={segment.label} className="flex items-center gap-2 text-[13px]">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ background: segment.color }}
              aria-hidden="true"
            />
            <span className="truncate text-muted">{segment.label}</span>
            <span className="ml-auto pl-4 text-ink tnum">
              {total > 0 ? `${Math.round((Math.max(0, segment.value) / total) * 100)}%` : "—"}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
