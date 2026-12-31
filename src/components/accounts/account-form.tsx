"use client";

import { FormActions, useDialog, useUnsavedChanges } from "@/components/ui/form-dialog";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ReadyFieldset } from "@/components/ui/ready-fieldset";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { DatePicker } from "@/components/ui/date-picker";
import { FormCombobox, FormSelect, Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { useApiMutation } from "@/lib/api/hooks";
import { CURRENCY_CODES, CURRENCY_OPTIONS, type CurrencyCode } from "@/lib/money/currencies";
import { negateAmount } from "@/lib/money/format";
import { parseAmount } from "@/lib/money/parse";
import {
  ACCOUNT_TYPE_LABELS,
  ACCOUNT_TYPES,
  isDebtType,
  type AccountType,
} from "@/modules/accounts/types";

export type AccountValues = {
  name: string;
  type: AccountType | "";
  currency: CurrencyCode;
  /** As shown in the form: for cards and loans this is the amount owed. */
  amount: string;
  openingDate: string;
  includeInNetWorth: boolean;
};

const schema = (today: string) =>
  z
    .object({
      name: z
        .string()
        .trim()
        .min(1, "Give the account a name")
        .max(60, "Use 60 characters or fewer"),
      type: z.enum(ACCOUNT_TYPES, "Choose a type"),
      currency: z.enum(CURRENCY_CODES),
      amount: z.string().max(32),
      openingDate: z.iso
        .date("Choose a date")
        .refine((value) => value <= today, "The date cannot be in the future"),
      includeInNetWorth: z.boolean(),
    })
    .superRefine(({ amount, currency }, context) => {
      const result = parseAmount(amount.trim() || "0", currency);
      if (!result.ok) context.addIssue({ code: "custom", path: ["amount"], message: result.error });
    });

export function AccountForm(props: {
  defaults: AccountValues;
  today: string;
  /** Present when editing. */
  accountId?: string;
}) {
  const router = useRouter();
  const dialog = useDialog();
  const { mutateAsync } = useApiMutation<{ id: string }>();
  const [error, setError] = useState<string>();
  const form = useForm<AccountValues>({
    resolver: zodResolver(schema(props.today)) as never,
    defaultValues: props.defaults,
  });
  const { errors, isSubmitting } = form.formState;
  const [type, openingDate] = useWatch({ control: form.control, name: ["type", "openingDate"] });
  const editing = props.accountId !== undefined;
  useUnsavedChanges(form.formState.isDirty);

  const submit = form.handleSubmit(async ({ amount, currency, ...values }) => {
    setError(undefined);
    const typed = amount.trim() || "0";
    const body = {
      ...values,
      name: values.name.trim(),
      openingBalance: isDebtType(values.type) ? negateAmount(typed) : typed,
    };
    const result = await mutateAsync(
      editing
        ? { method: "PATCH", path: `/api/v1/accounts/${props.accountId}`, body }
        : { method: "POST", path: "/api/v1/accounts", body: { ...body, currency } },
    );
    if (result.ok) {
      toast.success(editing ? "Account saved" : "Account added");
      if (dialog) dialog.close();
      else router.push(`/accounts/${result.data.id}`);
      router.refresh();
      return;
    }
    const { name, openingBalance, openingDate } = result.fields ?? {};
    if (name) form.setError("name", { message: name });
    if (openingBalance) form.setError("amount", { message: openingBalance });
    if (openingDate) form.setError("openingDate", { message: openingDate });
    if (!name && !openingBalance && !openingDate) setError(result.message);
  });

  return (
    <form method="post" onSubmit={submit} noValidate>
      <ReadyFieldset className="space-y-4">
        {error && <Notice tone="error">{error}</Notice>}
        <Input label="Account name" error={errors.name?.message} {...form.register("name")} />
        <FormSelect
          control={form.control}
          name="type"
          label="Type"
          placeholder="Choose a type"
          options={ACCOUNT_TYPES.map((value) => ({ value, label: ACCOUNT_TYPE_LABELS[value] }))}
        />
        <FormCombobox
          control={form.control}
          name="currency"
          label="Currency"
          disabled={editing}
          hint={editing ? "The currency of an account cannot be changed" : undefined}
          options={CURRENCY_OPTIONS}
        />
        <Input
          label={isDebtType(type) ? "Amount you owe" : "Opening balance"}
          inputMode="decimal"
          placeholder="0"
          hint={
            isDebtType(type)
              ? "Use a minus sign if you have paid more than you owe"
              : "Use a minus sign if the account is overdrawn"
          }
          error={errors.amount?.message}
          {...form.register("amount")}
        />
        <DatePicker
          label="As of date"
          max={props.today}
          value={openingDate}
          error={errors.openingDate?.message}
          onChange={(value) =>
            form.setValue("openingDate", value, { shouldDirty: true, shouldValidate: true })
          }
        />
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            {...form.register("includeInNetWorth")}
          />
          Include in net worth
        </label>
        <FormActions
          submit={editing ? "Save changes" : "Add account"}
          busy={isSubmitting}
          cancelHref={editing ? `/accounts/${props.accountId}` : "/accounts"}
        />
      </ReadyFieldset>
    </form>
  );
}
