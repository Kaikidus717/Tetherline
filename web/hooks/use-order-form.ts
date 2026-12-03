"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";

import type { SessionInfo, Side } from "@/lib/api";
import {
  defaultOrderValues,
  defaultPriceFor,
  orderFormSchema,
  type OrderFormValues,
} from "@/lib/order-form";

export function useOrderForm(session: SessionInfo | null) {
  const form = useForm<OrderFormValues>({
    resolver: zodResolver(orderFormSchema),
    defaultValues: defaultOrderValues(session),
    mode: "onBlur",
  });

  useEffect(() => {
    form.reset(defaultOrderValues(session));
  }, [form, session?.sessionId]);

  const setSide = (side: Side) => {
    form.setValue("side", side, { shouldDirty: true, shouldValidate: true });
    form.setValue("priceInTicks", defaultPriceFor(session, side), {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  return { form, setSide };
}
