"use client";

import type { UseFormReturn } from "react-hook-form";
import { useState } from "react";

import { ErrorState } from "@/components/shared/error-state";
import type { LimitsResponse, Preset, SessionInfo, Side } from "@/lib/api";
import { defaultPriceFor, type OrderFormValues } from "@/lib/order-form";
import type { ScenarioDefinition } from "@/lib/scenarios";
import { cn } from "@/lib/utils";

import { ConfirmOrderDialog } from "./confirm-order-dialog";
import { ScenarioPresets } from "./scenario-presets";
import { TicketActions } from "./ticket-actions";
import { TicketFields } from "./ticket-fields";

export function OrderTicket({
  form,
  session,
  limits,
  preset,
  simulating,
  placing,
  canTrade,
  disabledReason,
  onSimulate,
  onExecute,
}: {
  form: UseFormReturn<OrderFormValues>;
  session: SessionInfo | null;
  limits: LimitsResponse | undefined;
  preset: Preset;
  simulating: boolean;
  placing: boolean;
  canTrade: boolean;
  disabledReason?: string;
  onSimulate: (values: OrderFormValues) => void;
  onExecute: (values: OrderFormValues) => void;
}) {
  const [confirmValues, setConfirmValues] = useState<OrderFormValues | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const side = form.watch("side");
  const busy = simulating || placing;
  const maxLots = limits?.mandate.maxBaseLotsPerOrder;

  const setSide = (next: Side) => {
    form.setValue("side", next, { shouldDirty: true, shouldValidate: true });
    form.setValue("priceInTicks", defaultPriceFor(session, next), {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  const submitSimulation = form.handleSubmit((values) => onSimulate(values));
  const submitExecution = form.handleSubmit((values) => {
    setConfirmValues(values);
    setConfirmOpen(true);
  });

  const pickScenario = (scenario: ScenarioDefinition) => {
    form.setValue("side", scenario.side, { shouldDirty: true, shouldValidate: true });
    form.setValue("numBaseLots", String(scenario.numBaseLots), {
      shouldDirty: true,
      shouldValidate: true,
    });
    form.setValue("priceInTicks", scenario.priceInTicks, {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  return (
    <section aria-labelledby="order-ticket-heading">
      <div className="border-b border-line px-4 py-3">
        <h2 id="order-ticket-heading" className="text-[12.5px] font-semibold text-ink">
          Order ticket
        </h2>
        <p className="mt-0.5 text-[10px] text-faint">Integer base lots · limit price in ticks</p>
      </div>

      <div className="space-y-4 p-4">
        {!canTrade && disabledReason ? (
          <div className="border border-warning/30 border-l-2 border-l-warning bg-warning/[0.05] px-3 py-2 text-[11px] leading-5 text-warning">
            {disabledReason}
          </div>
        ) : null}

        <fieldset disabled={!canTrade || busy} className="space-y-4 disabled:opacity-60">
          <ScenarioPresets onPick={pickScenario} />
          <TicketFields
            form={form}
            session={session}
            maxLots={maxLots}
            side={side}
            onSideChange={setSide}
          />
          <TicketActions
            form={form}
            simulating={simulating}
            placing={placing}
            busy={busy}
            canTrade={canTrade}
            onSimulate={submitSimulation}
            onExecute={submitExecution}
          />
        </fieldset>

        {!session ? (
          <ErrorState
            compact
            title="No active session"
            message="Start a normal or risk-breach sandbox session before entering an order."
          />
        ) : null}
      </div>

      <ConfirmOrderDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        values={confirmValues}
        preset={preset}
        pending={placing}
        onConfirm={() => {
          if (!confirmValues) return;
          onExecute(confirmValues);
          setConfirmOpen(false);
        }}
      />
    </section>
  );
}
