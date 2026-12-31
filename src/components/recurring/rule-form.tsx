"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { UNITS } from "@/components/recurring/describe";
import type { AccountOption, CategoryOption } from "@/components/transactions/transaction-form";
import { Button, buttonClass } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input, Select } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { ReadyFieldset } from "@/components/ui/ready-fieldset";
import { useApiMutation } from "@/lib/api/hooks";
import type { CurrencyCode } from "@/lib/money/currencies";
import { parseAmount } from "@/lib/money/parse";
import { FREQUENCIES } from "@/modules/recurring/schedule";
import { RULE_TYPES } from "@/modules/recurring/validation";

export type RuleValues = {
  name: string;
  type: (typeof RULE_TYPES)[number];
  accountId: string;
  toAccountId: string;
  categoryId: string;
  amount: string;
  receivedAmount: string;
  feeAmount: string;
  feeCategoryId: string;
  payee: string;
  notes: string;
  frequency: (typeof FREQUENCIES)[number];
  interval: string;
  startDate: string;
  endDate: string;
  autoPost: boolean;
};

type CurrencyOf = (accountId: string) => CurrencyCode | undefined;

const schema = (currencyOf: CurrencyOf) =>
  z
    .object({
      name: z.string().trim().min(1, "Enter a name").max(100, "Use 100 characters or fewer"),
      type: z.enum(RULE_TYPES),
      accountId: z.string().min(1, "Choose an account"),
      toAccountId: z.string(),
      categoryId: z.string(),
      amount: z.string().max(32),
      receivedAmount: z.string().max(32),
      feeAmount: z.string().max(32),
      feeCategoryId: z.string(),
      payee: z.string().max(100, "Use 100 characters or fewer"),
      notes: z.string().max(1000, "Use 1000 characters or fewer"),
      frequency: z.enum(FREQUENCIES),
      interval: z.string().regex(/^([1-9]\d?|100)$/, "Enter a whole number from 1 to 100"),
      startDate: z.string().min(1, "Choose a date"),
      endDate: z.string(),
      autoPost: z.boolean(),
    })
    .superRefine((values, context) => {
      const fail = (field: keyof RuleValues, message: string) =>
        context.addIssue({ code: "custom", path: [field], message });
      const check = (field: "amount" | "receivedAmount" | "feeAmount", currency: CurrencyCode) => {
        const text = values[field].trim();
        if (!text) return fail(field, "Enter an amount");
        const result = parseAmount(text, currency);
        if (!result.ok) fail(field, result.error);
        else if (result.minor <= 0n) fail(field, "Enter an amount above zero");
      };
      const from = currencyOf(values.accountId);
      if (from) check("amount", from);
      if (values.type === "transfer") {
        const to = currencyOf(values.toAccountId);
        if (!values.toAccountId) fail("toAccountId", "Choose an account");
        else if (values.toAccountId === values.accountId) {
          fail("toAccountId", "Choose a different account");
        }
        if (from && to && from !== to) check("receivedAmount", to);
        if (from && values.feeAmount.trim()) {
          check("feeAmount", from);
          if (!values.feeCategoryId) fail("feeCategoryId", "Choose a category for the fee");
        }
      } else if (!values.categoryId) fail("categoryId", "Choose a category");
      if (values.endDate && values.endDate < values.startDate) {
        fail("endDate", "The end date is before the first date");
      }
    });

const FIELDS = [
  "name",
  "accountId",
  "toAccountId",
  "categoryId",
  "amount",
  "receivedAmount",
  "feeAmount",
  "feeCategoryId",
  "payee",
  "notes",
  "frequency",
  "interval",
  "startDate",
  "endDate",
  "autoPost",
] as const;

const TYPE_LABELS = { expense: "Expense", income: "Income", transfer: "Transfer" };

export function RuleForm(props: {
  defaults: RuleValues;
  accounts: AccountOption[];
  categories: CategoryOption[];
  /** Present when editing. */
  ruleId?: string;
}) {
  const router = useRouter();
  const { mutateAsync } = useApiMutation();
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const editing = props.ruleId !== undefined;
  const currencyOf: CurrencyOf = (id) => props.accounts.find((a) => a.id === id)?.currency;
  const form = useForm<RuleValues>({
    resolver: zodResolver(schema(currencyOf)) as never,
    defaultValues: props.defaults,
  });
  const { errors, isSubmitting } = form.formState;
  const [type, accountId, toAccountId, feeAmount, frequency, startDate, endDate] = useWatch({
    control: form.control,
    name: ["type", "accountId", "toAccountId", "feeAmount", "frequency", "startDate", "endDate"],
  });
  const transfer = type === "transfer";
  const currency = currencyOf(accountId);
  const received = currencyOf(toAccountId);
  const exchange = transfer && !!currency && !!received && currency !== received;
  const categories = props.categories.filter((c) => c.kind === (transfer ? "expense" : type));
  const shortMonths =
    (frequency === "monthly" && Number(startDate.slice(8)) > 28) ||
    (frequency === "yearly" && startDate.slice(5) === "02-29");

  const submit = form.handleSubmit(async (values) => {
    setError(undefined);
    const { type } = values;
    const transfer = type === "transfer";
    const between = exchange && transfer;
    const fee = transfer && values.feeAmount.trim();
    const result = await mutateAsync({
      method: editing ? "PUT" : "POST",
      path: editing ? `/api/v1/recurring/${props.ruleId}` : "/api/v1/recurring",
      body: {
        name: values.name,
        type,
        accountId: values.accountId,
        toAccountId: transfer ? values.toAccountId : null,
        categoryId: transfer ? null : values.categoryId,
        amount: values.amount.trim(),
        receivedAmount: between ? values.receivedAmount.trim() : null,
        feeAmount: fee || null,
        feeCategoryId: fee ? values.feeCategoryId : null,
        payee: transfer ? null : values.payee,
        notes: values.notes,
        frequency: values.frequency,
        interval: Number(values.interval),
        startDate: values.startDate,
        endDate: values.endDate || null,
        autoPost: !between && values.autoPost,
      },
    });
    if (result.ok) {
      setSaved(true);
      toast.success(editing ? "Changes saved" : "Rule added");
      router.push("/recurring");
      router.refresh();
      return;
    }
    const invalid = FIELDS.filter((field) => result.fields?.[field]);
    for (const field of invalid) form.setError(field, { message: result.fields![field] });
    if (invalid.length === 0) setError(result.message);
  });

  const accountOptions = (
    <>
      <option value="" disabled>
        Choose an account
      </option>
      {props.accounts.map((account) => (
        <option key={account.id} value={account.id}>
          {account.label}
        </option>
      ))}
    </>
  );
  const categoryOptions = (empty: string) => (
    <>
      <option value="">{empty}</option>
      {categories.map((category) => (
        <option key={category.id} value={category.id}>
          {category.label}
        </option>
      ))}
    </>
  );

  return (
    <form method="post" onSubmit={submit} noValidate>
      <ReadyFieldset className="space-y-4">
        {error && <Notice tone="error">{error}</Notice>}
        <Input
          label="Name"
          placeholder="Rent, Salary…"
          autoComplete="off"
          error={errors.name?.message}
          {...form.register("name")}
        />
        <Select
          label="Type"
          {...form.register("type", {
            // A category of one kind does not fit another.
            onChange: () => {
              form.setValue("categoryId", "");
              form.clearErrors("categoryId");
            },
          })}
        >
          {RULE_TYPES.map((value) => (
            <option key={value} value={value}>
              {TYPE_LABELS[value]}
            </option>
          ))}
        </Select>
        <Select
          label={transfer ? "From account" : "Account"}
          error={errors.accountId?.message}
          {...form.register("accountId")}
        >
          {accountOptions}
        </Select>
        {transfer ? (
          <Select
            label="To account"
            error={errors.toAccountId?.message}
            {...form.register("toAccountId")}
          >
            {accountOptions}
          </Select>
        ) : (
          <Select
            // Remounted with the type, so the list never shows a choice from the other kind.
            key={type}
            label="Category"
            error={errors.categoryId?.message}
            {...form.register("categoryId")}
          >
            {categoryOptions("Choose a category")}
          </Select>
        )}
        <Input
          label={currency ? `Amount (${currency})` : "Amount"}
          inputMode="decimal"
          autoComplete="off"
          hint="You can change it each time, for bills that vary"
          error={errors.amount?.message}
          {...form.register("amount")}
        />
        {exchange && (
          <Input
            label={`Usually received (${received})`}
            inputMode="decimal"
            autoComplete="off"
            error={errors.receivedAmount?.message}
            {...form.register("receivedAmount")}
          />
        )}
        {transfer && (
          <>
            <Input
              label={currency ? `Fee (${currency}, optional)` : "Fee (optional)"}
              inputMode="decimal"
              autoComplete="off"
              error={errors.feeAmount?.message}
              {...form.register("feeAmount")}
            />
            {feeAmount.trim() && (
              <Select
                label="Fee category"
                error={errors.feeCategoryId?.message}
                {...form.register("feeCategoryId")}
              >
                {categoryOptions("Choose a category")}
              </Select>
            )}
          </>
        )}
        <div className="grid grid-cols-[1fr_8rem] items-start gap-3">
          <Select label="Repeats" error={errors.frequency?.message} {...form.register("frequency")}>
            {FREQUENCIES.map((value) => (
              <option key={value} value={value}>
                {value[0]!.toUpperCase() + value.slice(1)}
              </option>
            ))}
          </Select>
          <Input
            label={`Every (${UNITS[frequency]}s)`}
            inputMode="numeric"
            autoComplete="off"
            error={errors.interval?.message}
            {...form.register("interval")}
          />
        </div>
        <DatePicker
          label="First date"
          value={startDate}
          hint={shortMonths ? "Shorter months use their last day" : undefined}
          error={errors.startDate?.message}
          onChange={(value) => form.setValue("startDate", value, { shouldValidate: true })}
        />
        <DatePicker
          label="Last date (optional)"
          clearable
          value={endDate}
          error={errors.endDate?.message}
          onChange={(value) => form.setValue("endDate", value, { shouldValidate: true })}
        />
        {!transfer && (
          <Input
            label={type === "income" ? "From (optional)" : "Paid to (optional)"}
            error={errors.payee?.message}
            {...form.register("payee")}
          />
        )}
        <Input label="Notes (optional)" error={errors.notes?.message} {...form.register("notes")} />
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 size-4 accent-primary"
            disabled={exchange}
            {...(exchange ? { checked: false, readOnly: true } : form.register("autoPost"))}
          />
          <span>
            Record automatically
            <span className="block text-muted-foreground">
              {exchange
                ? "Not between currencies: what arrives varies, so you confirm these."
                : "Otherwise it waits for you to confirm on the due date."}
            </span>
          </span>
        </label>
        {errors.autoPost && <Notice tone="error">{errors.autoPost.message}</Notice>}
        <div className="flex justify-end gap-2">
          <Link href="/recurring" className={buttonClass("secondary")}>
            Cancel
          </Link>
          <Button type="submit" disabled={isSubmitting || saved}>
            {editing ? "Save changes" : "Add rule"}
          </Button>
        </div>
      </ReadyFieldset>
    </form>
  );
}
