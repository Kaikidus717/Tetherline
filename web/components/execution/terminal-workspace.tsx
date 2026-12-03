"use client";

import type { UseFormReturn } from "react-hook-form";

import type { ExecutionEvidence } from "@/hooks/use-execution";
import type { LimitsResponse, Preset, SessionInfo } from "@/lib/api";
import type { OrderFormValues } from "@/lib/order-form";

import { AgentMandatePanel } from "./agent-mandate-panel";
import { OrderTicket } from "./order-ticket";
import { RiskAssessmentPanel } from "./risk-assessment-panel";

export function TerminalWorkspace({
  session,
  limits,
  label,
  preset,
  form,
  simulation,
  execution,
  simulating,
  placing,
  canTrade,
  disabledReason,
  busy,
  onPause,
  onResume,
  onClose,
  onSimulate,
  onExecute,
}: {
  session: SessionInfo | null;
  limits: LimitsResponse | undefined;
  label: string | null;
  preset: Preset;
  form: UseFormReturn<OrderFormValues>;
  simulation: ExecutionEvidence | null;
  execution: ExecutionEvidence | null;
  simulating: boolean;
  placing: boolean;
  canTrade: boolean;
  disabledReason?: string;
  busy: boolean;
  onPause: () => void;
  onResume: () => void;
  onClose: () => void;
  onSimulate: (values: OrderFormValues) => void;
  onExecute: (values: OrderFormValues) => void;
}) {
  return (
    <div className="panel grid overflow-hidden divide-y divide-line xl:grid-cols-[232px_minmax(0,420px)_minmax(0,1fr)] xl:divide-x xl:divide-y-0">
      <div className="order-2 xl:order-none">
        <AgentMandatePanel
          session={session}
          limits={limits}
          label={label}
          busy={busy}
          onPause={onPause}
          onResume={onResume}
          onClose={onClose}
        />
      </div>

      <div className="order-1 xl:order-none">
        <OrderTicket
          form={form}
          session={session}
          limits={limits}
          preset={preset}
          simulating={simulating}
          placing={placing}
          canTrade={canTrade}
          disabledReason={disabledReason}
          onSimulate={onSimulate}
          onExecute={onExecute}
        />
      </div>

      <div className="order-3 border-line xl:order-none xl:border-l" aria-label="Execution boundary assessment">
        <RiskAssessmentPanel
          session={session}
          limits={limits}
          simulation={simulation}
          execution={execution}
        />
      </div>
    </div>
  );
}
