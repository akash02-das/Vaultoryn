"use client";

import { FormActions, useDialog, useUnsavedChanges } from "@/components/ui/form-dialog";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ReadyFieldset } from "@/components/ui/ready-fieldset";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { DatePicker } from "@/components/ui/date-picker";
import { FormCombobox, Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { useApiMutation } from "@/lib/api/hooks";
import { CURRENCY_CODES, CURRENCY_OPTIONS, type CurrencyCode } from "@/lib/money/currencies";
import { parseAmount } from "@/lib/money/parse";

export type TransactionValues = {
  type: "expense" | "income";
  date: string;
  accountId: string;
  categoryId: string;
  amount: string;
  refund: boolean;
  originalCurrency: CurrencyCode | "";
  originalAmount: string;
  payee: string;
  notes: string;
};

type Option = { id: string; label: string };
export type AccountOption = Option & { currency: CurrencyCode };
export type CategoryOption = Option & { kind: "expense" | "income" };

const schema = (today: string, currencyOf: (accountId: string) => CurrencyCode | undefined) =>
  z
    .object({
      type: z.enum(["expense", "income"]),
      date: z.iso
        .date("Choose a date")
        .refine((value) => value <= today, "The date cannot be in the future"),
      accountId: z.string().min(1, "Choose an account"),
      categoryId: z.string().min(1, "Choose a category"),
      amount: z.string().max(32),
      refund: z.boolean(),
      originalCurrency: z.union([z.enum(CURRENCY_CODES), z.literal("")]),
      originalAmount: z.string().max(32),
      payee: z.string().max(100, "Use 100 characters or fewer"),
      notes: z.string().max(1000, "Use 1000 characters or fewer"),
    })
    .superRefine((values, context) => {
      const check = (field: "amount" | "originalAmount", currency: CurrencyCode) => {
        const text = values[field].trim();
        const result = text ? parseAmount(text, currency) : undefined;
        const message = !result
          ? "Enter an amount"
          : !result.ok
            ? result.error
            : result.minor <= 0n
              ? "Enter an amount above zero"
              : undefined;
        if (message) context.addIssue({ code: "custom", path: [field], message });
      };
      const currency = currencyOf(values.accountId);
      if (currency) check("amount", currency);
      if (values.originalCurrency) check("originalAmount", values.originalCurrency);
    });

const FIELDS = [
  "date",
  "accountId",
  "categoryId",
  "amount",
  "refund",
  "originalCurrency",
  "originalAmount",
  "payee",
  "notes",
] as const;

export function TransactionForm(props: {
  defaults: TransactionValues;
  accounts: AccountOption[];
  categories: CategoryOption[];
  today: string;
  /** Present when editing. */
  transactionId?: string;
  /** Chosen above the form when adding. */
  type?: "expense" | "income";
}) {
  const router = useRouter();
  const dialog = useDialog();
  const { mutateAsync } = useApiMutation();
  const [error, setError] = useState<string>();
  // Stays disabled while the next page loads.
  const [saved, setSaved] = useState(false);
  // One key per form, so that a repeated submission is recorded once. Browsers only offer
  // randomUUID on secure addresses; without it the disabled button is the protection.
  const [idempotencyKey] = useState(() => globalThis.crypto?.randomUUID?.());
  const editing = props.transactionId !== undefined;
  const currencyOf = (id: string) => props.accounts.find((a) => a.id === id)?.currency;
  const form = useForm<TransactionValues>({
    resolver: zodResolver(schema(props.today, currencyOf)) as never,
    defaultValues: props.defaults,
  });
  const { errors, isSubmitting } = form.formState;
  useUnsavedChanges(form.formState.isDirty);
  const [type, accountId, originalCurrency, date] = useWatch({
    control: form.control,
    name: ["type", "accountId", "originalCurrency", "date"],
  });
  const currency = currencyOf(accountId);
  const categories = props.categories.filter((c) => c.kind === type);

  // What was typed stays when switching between expense and income; the category cannot.
  const chosenType = props.type;
  useEffect(() => {
    if (!chosenType || chosenType === form.getValues("type")) return;
    form.setValue("type", chosenType);
    form.setValue("categoryId", "");
    form.clearErrors("categoryId");
  }, [chosenType, form]);

  /** 100 taka must not silently become 100 dollars when the account changes. */
  function accountChanged(id: string) {
    const next = currencyOf(id);
    if (next === originalCurrency) {
      form.setValue("originalCurrency", "");
      form.setValue("originalAmount", "");
    }
    const saved = currencyOf(props.defaults.accountId);
    if (!editing) return;
    if (next !== saved) form.setValue("amount", "");
    else if (!form.getValues("amount")) form.setValue("amount", props.defaults.amount);
  }

  const submit = form.handleSubmit(async (values) => {
    setError(undefined);
    const { type, originalCurrency, originalAmount, refund, ...rest } = values;
    const body = {
      ...rest,
      amount: rest.amount.trim(),
      refund: type === "expense" && refund,
      originalCurrency: originalCurrency || null,
      originalAmount: originalCurrency ? originalAmount.trim() : null,
    };
    const result = await mutateAsync(
      editing
        ? { method: "PATCH", path: `/api/v1/transactions/${props.transactionId}`, body }
        : {
            method: "POST",
            path: "/api/v1/transactions",
            body: { ...body, type, idempotencyKey },
          },
    );
    if (result.ok) {
      setSaved(true);
      toast.success(editing ? "Changes saved" : "Transaction saved");
      if (dialog) dialog.close();
      else router.push("/transactions");
      router.refresh();
      return;
    }
    // The only conflict a new transaction can have: its key already recorded something else.
    if (result.status === 409) {
      return setError(
        "An earlier attempt was already saved. Check your transactions before adding it again.",
      );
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
          label={currency ? `Amount (${currency})` : "Amount"}
          inputMode="decimal"
          placeholder="0"
          autoComplete="off"
          error={errors.amount?.message}
          {...form.register("amount")}
        />
        <FormCombobox
          control={form.control}
          name="accountId"
          label="Account"
          placeholder="Choose an account"
          options={props.accounts.map((a) => ({ value: a.id, label: a.label }))}
          onChange={accountChanged}
        />
        <FormCombobox
          control={form.control}
          name="categoryId"
          label="Category"
          placeholder={categories.length ? "Choose a category" : `No ${type} categories yet`}
          options={categories.map((c) => ({ value: c.id, label: c.label }))}
        />
        <DatePicker
          label="Date"
          max={props.today}
          value={date}
          error={errors.date?.message}
          onChange={(value) =>
            form.setValue("date", value, { shouldDirty: true, shouldValidate: true })
          }
        />
        <Input
          label={type === "income" ? "From (optional)" : "Paid to (optional)"}
          error={errors.payee?.message}
          {...form.register("payee")}
        />
        <Input label="Notes (optional)" error={errors.notes?.message} {...form.register("notes")} />
        {type === "expense" && (
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" className="size-4 accent-primary" {...form.register("refund")} />
            This is a refund (money coming back)
          </label>
        )}
        <FormCombobox
          control={form.control}
          name="originalCurrency"
          label="Charged in another currency?"
          options={[
            { value: "", label: "No" },
            ...CURRENCY_OPTIONS.filter((o) => o.value !== currency),
          ]}
        />
        {originalCurrency && (
          <Input
            label={`Charged amount (${originalCurrency})`}
            inputMode="decimal"
            autoComplete="off"
            hint={`The amount above is what left your account${currency ? ` in ${currency}` : ""}`}
            error={errors.originalAmount?.message}
            {...form.register("originalAmount")}
          />
        )}
        <FormActions
          submit={editing ? "Save changes" : "Save"}
          busy={isSubmitting}
          done={saved}
          cancelHref="/transactions"
        />
      </ReadyFieldset>
    </form>
  );
}
