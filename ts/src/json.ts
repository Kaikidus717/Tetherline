import { PublicKey } from "@solana/web3.js";

/** Convert bigint/PublicKey values into JSON-safe strings for MCP/UI transport. */
export function toJsonSafe(value: unknown): unknown {
  if (typeof value === "bigint") return value.toString();
  if (value instanceof PublicKey) return value.toBase58();
  if (Array.isArray(value)) return value.map(toJsonSafe);
  if (value && typeof value === "object") {
    const maybeKey = value as { toBase58?: () => string };
    if (typeof maybeKey.toBase58 === "function") return maybeKey.toBase58();
    const out: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value)) {
      if (nested !== undefined) out[key] = toJsonSafe(nested);
    }
    return out;
  }
  return value;
}

export function jsonStringifySafe(value: unknown): string {
  return JSON.stringify(toJsonSafe(value));
}
