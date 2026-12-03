"use client";

import type { UseFormReturn } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { OrderFormValues } from "@/lib/order-form";

export function TicketActions({
  form,
  simulating,
  placing,
  busy,
  canTrade,
  onSimulate,
  onExecute,
}: {
  form: UseFormReturn<OrderFormValues>;
  simulating: boolean;
  placing: boolean;
  busy: boolean;
  canTrade: boolean;
  onSimulate: () => void;
  onExecute: () => void;
}) {
  const errors = form.formState.errors;

  return (
    <>
      <details className="border border-line bg-raised/40">
        <summary className="flex min-h-[38px] cursor-pointer list-none items-center justify-between px-3 text-[10.5px] font-medium text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
          Advanced order parameters
          <span className="text-[9px] font-normal text-faint">
            match limit · min fill · last slot
          </span>
        </summary>
        <div className="grid grid-cols-3 gap-2 border-t border-line p-3">
          <div className="space-y-1">
            <Label htmlFor="match-limit">Match limit</Label>
            <Input
              id="match-limit"
              inputMode="numeric"
              className="mono h-9"
              aria-invalid={Boolean(errors.matchLimit)}
              {...form.register("matchLimit")}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="min-fill">Min fill</Label>
            <Input
              id="min-fill"
              inputMode="numeric"
              className="mono h-9"
              aria-invalid={Boolean(errors.minBaseLotsToFill)}
              {...form.register("minBaseLotsToFill")}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="last-valid-slot">Last slot</Label>
            <Input
              id="last-valid-slot"
              inputMode="numeric"
              className="mono h-9"
              aria-invalid={Boolean(errors.lastValidSlot)}
              {...form.register("lastValidSlot")}
            />
          </div>
        </div>
      </details>

      <div className="grid grid-cols-2 gap-2 pt-0.5">
        <Button
          type="button"
          variant="secondary"
          className="h-11"
          onClick={onSimulate}
          loading={simulating}
          disabled={busy || !canTrade}
        >
          Simulate order
        </Button>
        <Button
          type="button"
          variant="primary"
          className="h-11"
          onClick={onExecute}
          loading={placing}
          disabled={busy || !canTrade}
        >
          Execute order
        </Button>
      </div>

      <p className="text-[10px] leading-4 text-faint">
        Simulate uses the read-only path. Execute commits a local LiteSVM transaction. No live
        Phoenix order is sent.
      </p>
    </>
  );
}
