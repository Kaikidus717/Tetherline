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
    <div className="space-y-4">
      <section className="panel" aria-label="Order ticket">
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
      </section>

      <section className="panel" aria-label="Agent and mandate">
        <AgentMandatePanel
          session={session}
          limits={limits}
          busy={busy}
          onPause={onPause}
          onResume={onResume}
          onClose={onClose}
        />
      </section>

      <section className="panel" aria-label="Risk checks">
        <RiskAssessmentPanel
          session={session}
          limits={limits}
          simulation={simulation}
          execution={execution}
        />
      </section>
    </div>
  );
}
