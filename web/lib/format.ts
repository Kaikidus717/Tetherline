export const MAX_U64 = "18446744073709551615";

type NumericValue = string | bigint | number;

export function isU64Max(value: string | null | undefined): boolean {
  return value === MAX_U64;
}

export function toBigInt(value: NumericValue): bigint {
  if (typeof value === "bigint") return value;
  if (typeof value === "number") {
    if (!Number.isInteger(value)) {
      throw new Error(`expected an integer, received ${value}`);
    }
    return BigInt(value);
  }
  return BigInt(value);
}

function groupDigits(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** Group an integer string without converting through Number. */
export function formatInteger(value: NumericValue): string {
  const raw = toBigInt(value).toString();
  const negative = raw.startsWith("-");
  return `${negative ? "-" : ""}${groupDigits(negative ? raw.slice(1) : raw)}`;
}

export function formatQuoteLots(value: NumericValue, decimals: number): string {
  const amount = toBigInt(value);
  const negative = amount < 0n;
  const absolute = negative ? -amount : amount;
  const base = 10n ** BigInt(decimals);
  const whole = absolute / base;
  const fraction = absolute % base;
  const fractionText =
    decimals === 0
      ? ""
      : fraction.toString().padStart(decimals, "0").replace(/0+$/, "");
  return `${negative ? "-" : ""}${groupDigits(whole.toString())}${
    fractionText ? `.${fractionText}` : ""
  }`;
}

export function formatQuoteLotsSigned(
  value: NumericValue,
  decimals: number,
): string {
  const amount = toBigInt(value);
  return `${amount > 0n ? "+" : ""}${formatQuoteLots(amount, decimals)}`;
}

export function formatBaseLots(value: NumericValue): string {
  return formatInteger(value);
}

export function formatTicks(value: NumericValue): string {
  return formatInteger(value);
}

export function shortRef(value: string, head = 6, tail = 4): string {
  if (value.length <= head + tail + 1) return value;
  return `${value.slice(0, head)}…${value.slice(-tail)}`;
}

export function formatUnixSeconds(seconds: number): string {
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: "UTC",
  }).format(new Date(seconds * 1000));
}

export function formatClock(milliseconds: number): string {
  return new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(new Date(milliseconds));
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(safe / 60);
  const remainder = safe % 60;
  return `${minutes}m ${remainder.toString().padStart(2, "0")}s`;
}

export function ratioPercent(
  numerator: string | bigint,
  denominator: string | bigint,
): number | null {
  const den = toBigInt(denominator);
  if (den <= 0n) return null;
  const num = toBigInt(numerator);
  const absolute = num < 0n ? -num : num;
  const tenths = (absolute * 1000n) / den;
  return Number(tenths) / 10;
}

export function ratioMultiple(
  numerator: string | bigint,
  denominator: string | bigint,
): number | null {
  const den = toBigInt(denominator);
  if (den <= 0n) return null;
  const num = toBigInt(numerator);
  const hundredths = (num * 100n) / den;
  return Number(hundredths) / 100;
}

export function displayLimit(
  value: string,
  formatter: (value: string) => string = formatInteger,
): string {
  return isU64Max(value) ? "Unlimited" : formatter(value);
}

export function isPositive(value: string): boolean {
  return BigInt(value) > 0n;
}
