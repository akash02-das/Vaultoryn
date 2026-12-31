"use client";

import { FormActions, useDialog, useUnsavedChanges } from "@/components/ui/form-dialog";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { DatePicker } from "@/components/ui/date-picker";
import { FormCombobox, Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { ReadyFieldset } from "@/components/ui/ready-fieldset";
import { useApiMutation } from "@/lib/api/hooks";
import { CURRENCY_CODES, CURRENCY_OPTIONS, type CurrencyCode } from "@/lib/money/currencies";
import { parseAmount } from "@/lib/money/parse";

export type GoalValues = {
  name: string;
  targetAmount: string;
  currency: CurrencyCode;
  targetDate: string;
  accountId: string;
  notes: string;
};

const schema = (today: string, keptDate: string) =>
  z
    .object({
      name: z.string().trim().min(1, "Enter a name").max(100, "Use 100 characters or fewer"),
      targetAmount: z.string().max(32),
      currency: z.enum(CURRENCY_CODES),
      targetDate: z.string(),
      accountId: z.string(),
      notes: z.string().max(1000, "Use 1000 characters or fewer"),
    })
    .superRefine(({ targetAmount, currency, targetDate }, context) => {
      const fail = (field: keyof GoalValues, message: string) =>
        context.addIssue({ code: "custom", path: [field], message });
      const result = parseAmount(targetAmount, currency);
      if (!result.ok) fail("targetAmount", result.error);
      else if (result.minor <= 0n) fail("targetAmount", "Enter an amount above zero");
      if (targetDate && targetDate !== keptDate && targetDate < today) {
        fail("targetDate", "Choose a date from today on");
      }
    });

const FIELDS = ["name", "targetAmount", "currency", "targetDate", "accountId", "notes"] as const;

export function GoalForm(props: {
  defaults: GoalValues;
  accounts: { id: string; label: string }[];
  today: string;
  /** Present when editing. */
  goalId?: string;
}) {
  const router = useRouter();
  const dialog = useDialog();
  const { mutateAsync } = useApiMutation<{ id: string }>();
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const editing = props.goalId !== undefined;
  const form = useForm<GoalValues>({
    resolver: zodResolver(schema(props.today, props.defaults.targetDate)),
    defaultValues: props.defaults,
  });
  const { errors, isSubmitting } = form.formState;
  useUnsavedChanges(form.formState.isDirty);
  const [currency, targetDate, accountId] = useWatch({
    control: form.control,
    name: ["currency", "targetDate", "accountId"],
  });

  const submit = form.handleSubmit(async (values) => {
    setError(undefined);
    const result = await mutateAsync({
      method: editing ? "PUT" : "POST",
      path: editing ? `/api/v1/goals/${props.goalId}` : "/api/v1/goals",
      body: {
        ...values,
        targetAmount: values.targetAmount.trim(),
        targetDate: values.targetDate || null,
        accountId: values.accountId || null,
      },
    });
    if (result.ok) {
      toast.success(editing ? "Changes saved" : "Goal added");
      setSaved(true);
      if (dialog) dialog.close();
      else router.push("/goals");
      router.refresh();
      return;
    }
    const invalid = FIELDS.filter((field) => result.fields?.[field]);
    for (const field of invalid) form.setError(field, { message: result.fields![field] });
    if (invalid.length === 0) setError(result.message);
  });

  return (
    <form method="post" onSubmit={submit} noValidate>
      <ReadyFieldset className="space-y-4">
        {error && <Notice tone="error">{error}</Notice>}
        <Input
          label="Name"
          placeholder="Laptop, Emergency fund…"
          autoComplete="off"
          error={errors.name?.message}
          {...form.register("name")}
        />
        <Input
          label={`Target amount (${currency})`}
          inputMode="decimal"
          autoComplete="off"
          error={errors.targetAmount?.message}
          {...form.register("targetAmount")}
        />
        <FormCombobox
          control={form.control}
          name="currency"
          label="Currency"
          options={CURRENCY_OPTIONS}
        />
        <DatePicker
          label="Target date (optional)"
          clearable
          value={targetDate}
          hint="Needed to work out a monthly amount"
          error={errors.targetDate?.message}
          onChange={(value) =>
            form.setValue("targetDate", value, { shouldDirty: true, shouldValidate: true })
          }
        />
        <FormCombobox
          control={form.control}
          name="accountId"
          label="Saved in an account?"
          hint={
            accountId
              ? "The account's balance counts as saved. Move money into it to make progress."
              : "Without one, you record what you set aside on the goal."
          }
          options={[
            { value: "", label: "No" },
            ...props.accounts.map((a) => ({ value: a.id, label: a.label })),
          ]}
        />
        <Input label="Notes (optional)" error={errors.notes?.message} {...form.register("notes")} />
        <FormActions
          submit={editing ? "Save changes" : "Add goal"}
          busy={isSubmitting}
          done={saved}
          cancelHref="/goals"
        />
      </ReadyFieldset>
    </form>
  );
}
