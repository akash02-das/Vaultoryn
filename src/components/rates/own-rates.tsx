"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input, Select } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { ListSkeleton, LoadError } from "@/components/ui/query-state";
import { ReadyFieldset } from "@/components/ui/ready-fieldset";
import { useApiMutation, useOwnRates, type OwnRate } from "@/lib/api/hooks";
import { formatDate } from "@/lib/format-date";
import { CURRENCIES, CURRENCY_CODES, type CurrencyCode } from "@/lib/money/currencies";
import { setRateSchema } from "@/modules/rates/validation";

type Values = z.input<typeof setRateSchema>;

export function OwnRates(props: { base: CurrencyCode; today: string; currency: CurrencyCode }) {
  const own = useOwnRates();
  const { mutateAsync, isPending } = useApiMutation();
  const [error, setError] = useState<string>();
  const form = useForm<Values>({
    resolver: zodResolver(setRateSchema),
    defaultValues: { currency: props.currency, rate: "", date: props.today },
  });
  const { errors, isSubmitting } = form.formState;
  const [currency, date] = useWatch({ control: form.control, name: ["currency", "date"] });
  // Rates set against an earlier base currency are kept, but do nothing now.
  const rates = own.data?.filter((r) => r.baseCurrency === props.base);

  const submit = form.handleSubmit(async (values) => {
    setError(undefined);
    const result = await mutateAsync({ method: "PUT", path: "/api/v1/rates/own", body: values });
    if (result.ok) {
      toast.success("Your rate is saved");
      form.reset({ ...values, rate: "" });
      return;
    }
    const fields = result.fields ?? {};
    for (const name of ["currency", "rate", "date"] as const) {
      if (fields[name]) form.setError(name, { message: fields[name] });
    }
    if (!Object.keys(fields).length) setError(result.message);
  });

  async function remove(rate: OwnRate) {
    setError(undefined);
    const result = await mutateAsync({ method: "DELETE", path: `/api/v1/rates/own/${rate.id}` });
    if (result.ok) toast.success("Your rate is removed");
    else setError(result.message);
  }

  return (
    <Panel
      title="Your own rates"
      description="For your bank's rate. It is used from its date until you set a newer one."
    >
      {error && <Notice tone="error">{error}</Notice>}
      <form method="post" onSubmit={submit} noValidate>
        <ReadyFieldset className="grid gap-4 sm:grid-cols-3">
          <Select label="Currency" error={errors.currency?.message} {...form.register("currency")}>
            {CURRENCY_CODES.filter((code) => code !== props.base).map((code) => (
              <option key={code} value={code}>
                {code}: {CURRENCIES[code].name}
              </option>
            ))}
          </Select>
          <Input
            label={`1 ${currency} in ${props.base}`}
            inputMode="decimal"
            autoComplete="off"
            error={errors.rate?.message}
            {...form.register("rate")}
          />
          <DatePicker
            label="From"
            max={props.today}
            value={date ?? props.today}
            error={errors.date?.message}
            onChange={(value) => form.setValue("date", value, { shouldValidate: true })}
          />
          <div className="flex justify-end sm:col-span-3">
            <Button type="submit" disabled={isSubmitting}>
              Save rate
            </Button>
          </div>
        </ReadyFieldset>
      </form>

      {own.isError ? (
        <LoadError retry={() => void own.refetch()} />
      ) : !rates ? (
        <ListSkeleton rows={2} />
      ) : rates.length === 0 ? (
        <p className="text-sm text-muted-foreground">You have not set any rates.</p>
      ) : (
        <ul aria-label="Your rates" className="divide-y divide-border">
          {rates.map((rate) => (
            <li key={rate.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0 text-sm">
                <p className="font-medium break-words tabular-nums">
                  1 {rate.currency} = {rate.rate} {rate.baseCurrency}
                </p>
                <p className="text-muted-foreground">From {formatDate(rate.date)}</p>
              </div>
              <ConfirmButton
                destructive
                label="Remove"
                title={`Remove your ${rate.currency} rate?`}
                message="Totals go back to the published rate, or your earlier one."
                disabled={isPending}
                onConfirm={() => void remove(rate)}
              />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
