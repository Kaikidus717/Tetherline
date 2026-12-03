"use client";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import type { Preset } from "@/lib/api";
import type { OrderFormValues } from "@/lib/order-form";

export function ConfirmOrderDialog({
  open,
  onOpenChange,
  values,
  preset,
  pending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  values: OrderFormValues | null;
  preset: Preset;
  pending: boolean;
  onConfirm: () => void;
}) {
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Execute local LiteSVM order?"
      description="This submits a committing transaction to the sandbox. If a TETHERLINE rule fails after the Phoenix CPI, the runtime rolls back the attempted state changes."
      confirmLabel="Execute order"
      danger={preset === "risk_breach"}
      pending={pending}
      onConfirm={onConfirm}
    >
      {values ? (
        <dl className="grid grid-cols-2 gap-2 border border-line bg-raised/60 p-3 text-[11px]">
          <ConfirmValue
            label="Scenario"
            value={preset === "risk_breach" ? "Risk breach" : "Normal"}
          />
          <ConfirmValue label="Side" value={values.side === "bid" ? "Buy" : "Sell"} />
          <ConfirmValue label="Size" value={`${values.numBaseLots} base lots`} />
          <ConfirmValue label="Price" value={`${values.priceInTicks} ticks`} />
        </dl>
      ) : null}
    </ConfirmDialog>
  );
}

function ConfirmValue({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[9.5px] text-faint">{label}</dt>
      <dd className="mono mt-0.5 text-[11px] text-ink">{value}</dd>
    </div>
  );
}
