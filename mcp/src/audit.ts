import { appendFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";

import { toJsonSafe } from "@tetherline/sdk";

export interface AuditLoggerOptions {
  path: string;
  enabled: boolean;
}

const SECRET_KEY = /secret|private|keypair|seed|mnemonic/i;

function redact(value: unknown, depth = 0): unknown {
  if (depth > 6) return "[depth]";
  if (Array.isArray(value)) return value.map((entry) => redact(entry, depth + 1));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      out[key] = SECRET_KEY.test(key) ? "[redacted]" : redact(entry, depth + 1);
    }
    return out;
  }
  return value;
}

function summarizeResult(value: unknown): unknown {
  const safe = toJsonSafe(value);
  if (safe && typeof safe === "object") {
    const record = safe as Record<string, unknown>;
    if (Array.isArray(record.logs) && record.logs.length > 20) {
      return { ...record, logs: record.logs.slice(-20) };
    }
  }
  return safe;
}

/** Append-only JSONL audit trail. Never stores key material. */
export class AuditLogger {
  private readonly enabled: boolean;

  constructor(private readonly options: AuditLoggerOptions) {
    this.enabled = options.enabled;
  }

  async log(tool: string, args: unknown, result: unknown): Promise<void> {
    if (!this.enabled) return;
    try {
      await mkdir(dirname(this.options.path), { recursive: true });
      const record = {
        ts: new Date().toISOString(),
        tool,
        args: redact(args),
        result: summarizeResult(result),
      };
      await appendFile(this.options.path, `${JSON.stringify(record)}\n`, "utf8");
    } catch (error) {
      // Audit failures must not break trading/read tools; surface to stderr.
      console.error("tetherline-audit:", error);
    }
  }
}
