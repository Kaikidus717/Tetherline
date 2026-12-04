import type { OrderResponse } from "@/lib/api";

export interface EnforcementHighlight {
  stage: number;
  tone: "danger" | "success";
  label: string;
}

const MARGIN_RULES = new Set([
  "MAINTENANCE_CAP",
  "COLLATERAL_DROP",
  "MIN_FREE_COLLATERAL",
  "MIN_COLLATERAL",
  "LIQUIDATABLE",
]);

/**
 * Map a real sandbox response to the stage that decided it. This is derived
 * only from the decoded refusal rule; the API does not expose a per-stage
 * trace, so the diagram is labelled accordingly.
 */
export function enforcementHighlight(
  response: OrderResponse | null | undefined,
): EnforcementHighlight | null {
  if (!response) return null;
  if (response.accepted && response.execution.committed) {
    return { stage: 4, tone: "success", label: "Committed" };
  }
  if (response.accepted) {
    return { stage: 4, tone: "success", label: "Preview accepted" };
  }
  const rule = response.refusal?.rule;
  if (rule && MARGIN_RULES.has(rule)) {
    return { stage: 3, tone: "danger", label: rule };
  }
  if (rule) {
    return { stage: 1, tone: "danger", label: rule };
  }
  return {
    stage: 2,
    tone: "danger",
    label: response.refusal?.name ?? "Venue refused",
  };
}
