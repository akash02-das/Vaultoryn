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
import { useApiMutation } from "@/lib/api/hooks";
import { CURRENCIES, CURRENCY_CODES, type CurrencyCode } from "@/lib/money/currencies";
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
}) {
  const router = useRouter();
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
  const [type, accountId, originalCurrency, date] = useWatch({
    control: form.control,
    name: ["type", "accountId", "originalCurrency", "date"],
  });
  const currency = currencyOf(accountId);
  const categories = props.categories.filter((c) => c.kind === type);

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
      router.push("/transactions");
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
    <form method="post" onSubmit={submit} noValidate className="space-y-4">
      {error && <Notice tone="error">{error}</Notice>}
      {!editing && (
        <fieldset className="grid grid-cols-2 gap-2">
          <legend className="sr-only">Type</legend>
          {(["expense", "income"] as const).map((value) => (
            <label
              key={value}
              className="flex h-10 cursor-pointer items-center justify-center rounded-control border border-border text-sm font-medium capitalize has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:outline-2"
            >
              <input
                type="radio"
                value={value}
                className="sr-only"
                {...form.register("type", {
                  onChange: () => {
                    form.setValue("categoryId", "");
                    form.clearErrors("categoryId");
                  },
                })}
              />
              {value}
            </label>
          ))}
        </fieldset>
      )}
      <Input
        label={currency ? `Amount (${currency})` : "Amount"}
        inputMode="decimal"
        placeholder="0"
        autoComplete="off"
        error={errors.amount?.message}
        {...form.register("amount")}
      />
      <Select
        label="Account"
        error={errors.accountId?.message}
        {...form.register("accountId", { onChange: (e) => accountChanged(e.target.value) })}
      >
        <option value="" disabled>
          Choose an account
        </option>
        {props.accounts.map((account) => (
          <option key={account.id} value={account.id}>
            {account.label}
          </option>
        ))}
      </Select>
      <Select
        // Remounted with the type, so the list never shows a choice from the other kind.
        key={type}
        label="Category"
        error={errors.categoryId?.message}
        {...form.register("categoryId")}
      >
        <option value="" disabled>
          {categories.length ? "Choose a category" : `No ${type} categories yet`}
        </option>
        {categories.map((category) => (
          <option key={category.id} value={category.id}>
            {category.label}
          </option>
        ))}
      </Select>
      <DatePicker
        label="Date"
        max={props.today}
        value={date}
        error={errors.date?.message}
        onChange={(value) => form.setValue("date", value, { shouldValidate: true })}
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
      <Select
        label="Charged in another currency?"
        error={errors.originalCurrency?.message}
        {...form.register("originalCurrency")}
      >
        <option value="">No</option>
        {CURRENCY_CODES.filter((code) => code !== currency).map((code) => (
          <option key={code} value={code}>
            {code}: {CURRENCIES[code].name}
          </option>
        ))}
      </Select>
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
      <div className="flex justify-end gap-2">
        <Link href="/transactions" className={buttonClass("secondary")}>
          Cancel
        </Link>
        <Button type="submit" disabled={isSubmitting || saved}>
          {editing ? "Save changes" : "Save"}
        </Button>
      </div>
    </form>
  );
}
