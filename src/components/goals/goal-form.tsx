"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button, buttonClass } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input, Select } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { ReadyFieldset } from "@/components/ui/ready-fieldset";
import { useApiMutation } from "@/lib/api/hooks";
import { CURRENCIES, CURRENCY_CODES, type CurrencyCode } from "@/lib/money/currencies";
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
  const { mutateAsync } = useApiMutation<{ id: string }>();
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const editing = props.goalId !== undefined;
  const form = useForm<GoalValues>({
    resolver: zodResolver(schema(props.today, props.defaults.targetDate)),
    defaultValues: props.defaults,
  });
  const { errors, isSubmitting } = form.formState;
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
      if (editing) {
        form.reset(values);
      } else {
        setSaved(true);
        router.push("/goals");
      }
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
        <Select label="Currency" error={errors.currency?.message} {...form.register("currency")}>
          {CURRENCY_CODES.map((code) => (
            <option key={code} value={code}>
              {code}: {CURRENCIES[code].name}
            </option>
          ))}
        </Select>
        <DatePicker
          label="Target date (optional)"
          clearable
          value={targetDate}
          hint="Needed to work out a monthly amount"
          error={errors.targetDate?.message}
          onChange={(value) => form.setValue("targetDate", value, { shouldValidate: true })}
        />
        <Select
          label="Saved in an account?"
          error={errors.accountId?.message}
          hint={
            accountId
              ? "The account's balance counts as saved. Move money into it to make progress."
              : "Without one, you record what you set aside on the goal."
          }
          {...form.register("accountId")}
        >
          <option value="">No</option>
          {props.accounts.map((account) => (
            <option key={account.id} value={account.id}>
              {account.label}
            </option>
          ))}
        </Select>
        <Input label="Notes (optional)" error={errors.notes?.message} {...form.register("notes")} />
        <div className="flex justify-end gap-2">
          <Link href="/goals" className={buttonClass("secondary")}>
            Cancel
          </Link>
          <Button type="submit" disabled={isSubmitting || saved}>
            {editing ? "Save changes" : "Add goal"}
          </Button>
        </div>
      </ReadyFieldset>
    </form>
  );
}
