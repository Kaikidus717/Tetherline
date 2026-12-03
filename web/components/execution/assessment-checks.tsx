import { StatusIndicator, type StatusTone } from "@/components/shared/status-indicator";
import type { ExecutionEvidence } from "@/hooks/use-execution";
import type { LimitsResponse } from "@/lib/api";

function stateIsUnchanged(state: {
  traderBytesUnchanged: boolean;
  mandateBytesUnchanged: boolean;
  positionUnchanged: boolean;
  marginUnchanged: boolean;
  mandateCountersUnchanged: boolean;
}): boolean {
  return (
    state.traderBytesUnchanged &&
    state.mandateBytesUnchanged &&
    state.positionUnchanged &&
    state.marginUnchanged &&
    state.mandateCountersUnchanged
  );
}

const checkTone = (ok: boolean | null): StatusTone =>
  ok === null ? "neutral" : ok ? "success" : "danger";

export function AssessmentChecks({
  limits,
  simulation,
  execution,
}: {
  limits: LimitsResponse | undefined;
  simulation: ExecutionEvidence | null;
  execution: ExecutionEvidence | null;
}) {
  const active = execution ?? simulation;
  const isSimulation = active?.mode === "simulate";
  const mandateOk = limits ? !limits.expired && !limits.paused : null;
  const simulationOk = simulation ? simulation.response.accepted : null;
  const executionOk = execution ? execution.response.accepted : null;
  const stateOk = active ? stateIsUnchanged(active.response.state) : null;
  const stateTone: StatusTone = !active
    ? "neutral"
    : isSimulation
      ? stateOk
        ? "success"
        : "danger"
      : execution?.response.accepted
        ? stateOk
          ? "warning"
          : "success"
        : stateOk
          ? "success"
          : "danger";
  const stateLabel = !active
    ? "No result"
    : isSimulation
      ? stateOk
        ? "Unchanged · read-only"
        : "Changed during simulation"
      : execution?.response.accepted
        ? stateOk
          ? "Committed · no state change"
          : "Committed state changed"
        : stateOk
          ? "Rollback verified"
          : "Rollback incomplete";

  return (
    <div className="space-y-2 border-t border-line pt-3">
      <CheckRow
        label="Mandate status"
        value={
          !limits
            ? "Syncing"
            : limits.expired
              ? "Expired"
              : limits.paused
                ? "Paused"
                : "Active"
        }
        tone={checkTone(mandateOk)}
      />
      <CheckRow
        label="Simulation"
        value={
          !simulation
            ? "Not run"
            : simulation.response.accepted
              ? "Order permitted"
              : `Refused · ${simulation.response.refusal?.rule ?? simulation.response.refusal?.name ?? "risk rule"}`
        }
        tone={checkTone(simulationOk)}
      />
      <CheckRow
        label="Execution"
        value={
          !execution
            ? "Not executed"
            : execution.response.accepted
              ? "Committed"
              : `Refused · ${execution.response.refusal?.rule ?? execution.response.refusal?.name ?? "risk rule"}`
        }
        tone={checkTone(executionOk)}
      />
      <CheckRow label="State evidence" value={stateLabel} tone={stateTone} />
    </div>
  );
}

function CheckRow({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: StatusTone;
}) {
  return (
    <div className="flex items-center justify-between gap-3 text-[11px]">
      <span className="text-muted">{label}</span>
      <StatusIndicator label={value} tone={tone} />
    </div>
  );
}
