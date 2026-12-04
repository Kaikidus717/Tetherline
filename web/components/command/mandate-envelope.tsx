import Link from "next/link";

import type { LimitsResponse, SessionInfo } from "@/lib/api";
import { displayLimit, formatInteger } from "@/lib/format";
import { isExpiredAt, remainingSlots } from "@/lib/exact";

function Row({ label, value, tone = "text-ink" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <dt className="text-[10.5px] text-muted">{label}</dt>
      <dd className={`mono text-right text-[10.5px] ${tone}`}>{value}</dd>
    </div>
  );
}

export function MandateEnvelope({
  session,
  limits,
}: {
  session: SessionInfo;
  limits: LimitsResponse | undefined;
}) {
  if (!limits) {
    return (
      <p className="px-4 py-4 text-[11px] leading-5 text-muted">
        Reading mandate state from the sandbox. No authority facts are inferred while the
        mandate read is pending.
      </p>
    );
  }

  const mandate = limits.mandate;
  const remaining = remainingSlots(limits.currentSlot, mandate.expiresAtSlot);
  const expired = isExpiredAt(limits.currentSlot, mandate.expiresAtSlot) || limits.expired;

  return (
    <div className="px-4 py-2">
      <dl className="divide-y divide-line border-t border-line">
        <Row
          label="Order cap"
          value={`${formatInteger(mandate.ordersUsed)} / ${displayLimit(mandate.maxOrdersTotal)}`}
        />
        <Row label="Remaining orders" value={limits.remainingOrders ?? "Not returned"} />
        <Row
          label="Lifetime"
          value={expired ? "Expired" : `${formatInteger(remaining.toString())} slots remaining`}
          tone={expired ? "text-danger" : "text-ink"}
        />
        <Row label="Reduce-only" value={mandate.reduceOnly ? "Enabled" : "Disabled"} />
        <Row label="Anti-flip" value={mandate.allowFlip ? "Allowed" : "Blocked"} />
        <Row label="Preset" value={session.preset === "risk_breach" ? "Risk breach" : "Normal"} />
      </dl>
      <Link
        href="/risk"
        className="mt-2 inline-flex text-[10.5px] text-muted hover:text-ink"
      >
        Full constraint map
      </Link>
    </div>
  );
}
