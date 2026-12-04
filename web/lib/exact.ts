/**
 * Exact helpers for on-chain quantities serialized as decimal strings.
 *
 * Authoritative values stay in BigInt/string form. The only Number conversion
 * is safeChartNumber, which is explicitly limited to drawing geometry and
 * returns null when the integer value cannot be represented safely.
 */
export function absBigInt(value: string | bigint): bigint {
  const big = typeof value === "bigint" ? value : BigInt(value);
  return big < 0n ? -big : big;
}

export function deltaBigInt(pre: string, post: string | null): bigint | null {
  return post === null ? null : BigInt(post) - BigInt(pre);
}

export function safeChartNumber(value: string, decimals: number): number | null {
  if (decimals < 0 || decimals > 18) return null;
  const big = BigInt(value);
  if (absBigInt(big) > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(big) / 10 ** decimals;
}

export function remainingSlots(currentSlot: string, expirySlot: string): bigint {
  const current = BigInt(currentSlot);
  const expiry = BigInt(expirySlot);
  return expiry > current ? expiry - current : 0n;
}

export function isExpiredAt(currentSlot: string, expirySlot: string): boolean {
  return BigInt(currentSlot) >= BigInt(expirySlot);
}

export function maxBigInt(values: bigint[]): bigint {
  return values.reduce((max, value) => (value > max ? value : max), 0n);
}
