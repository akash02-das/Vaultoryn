"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ReadyFieldset } from "@/components/ui/ready-fieldset";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button, buttonClass } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input, Select } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { useApiMutation } from "@/lib/api/hooks";
import type { CurrencyCode } from "@/lib/money/currencies";
import { parseAmount } from "@/lib/money/parse";
import type { AccountOption, CategoryOption } from "./transaction-form";

export type TransferValues = {
  date: string;
  fromAccountId: string;
  toAccountId: string;
  amount: string;
  receivedAmount: string;
  feeAmount: string;
  feeCategoryId: string;
  notes: string;
};

type CurrencyOf = (accountId: string) => CurrencyCode | undefined;

const schema = (today: string, currencyOf: CurrencyOf) =>
  z
    .object({
      date: z.iso
        .date("Choose a date")
        .refine((value) => value <= today, "The date cannot be in the future"),
      fromAccountId: z.string().min(1, "Choose an account"),
      toAccountId: z.string().min(1, "Choose an account"),
      amount: z.string().max(32),
      receivedAmount: z.string().max(32),
      feeAmount: z.string().max(32),
      feeCategoryId: z.string(),
      notes: z.string().max(1000, "Use 1000 characters or fewer"),
    })
    .superRefine((values, context) => {
      const fail = (field: keyof TransferValues, message: string) =>
        context.addIssue({ code: "custom", path: [field], message });
      const check = (field: "amount" | "receivedAmount" | "feeAmount", currency: CurrencyCode) => {
        const text = values[field].trim();
        if (!text) return fail(field, "Enter an amount");
        const result = parseAmount(text, currency);
        if (!result.ok) fail(field, result.error);
        else if (result.minor <= 0n) fail(field, "Enter an amount above zero");
      };
      const from = currencyOf(values.fromAccountId);
      const to = currencyOf(values.toAccountId);
      if (values.fromAccountId && values.fromAccountId === values.toAccountId) {
        fail("toAccountId", "Choose a different account");
      }
      if (from) check("amount", from);
      if (from && to && from !== to) check("receivedAmount", to);
      if (from && values.feeAmount.trim()) {
        check("feeAmount", from);
        if (!values.feeCategoryId) fail("feeCategoryId", "Choose a category for the fee");
      }
    });

const FIELDS = [
  "date",
  "fromAccountId",
  "toAccountId",
  "amount",
  "receivedAmount",
  "feeAmount",
  "feeCategoryId",
  "notes",
] as const;

export function TransferForm(props: {
  defaults: TransferValues;
  accounts: AccountOption[];
  /** Expense categories, for the fee. */
  categories: CategoryOption[];
  today: string;
  /** Present when editing. */
  transferId?: string;
}) {
  const router = useRouter();
  const { mutateAsync } = useApiMutation();
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const [idempotencyKey] = useState(() => globalThis.crypto?.randomUUID?.());
  const editing = props.transferId !== undefined;
  const currencyOf: CurrencyOf = (id) => props.accounts.find((a) => a.id === id)?.currency;
  const form = useForm<TransferValues>({
    resolver: zodResolver(schema(props.today, currencyOf)) as never,
    defaultValues: props.defaults,
  });
  const { errors, isSubmitting } = form.formState;
  const [fromId, toId, feeAmount, date] = useWatch({
    control: form.control,
    name: ["fromAccountId", "toAccountId", "feeAmount", "date"],
  });
  const from = currencyOf(fromId);
  const to = currencyOf(toId);
  const exchange = from !== undefined && to !== undefined && from !== to;

  /** A figure typed in one currency must not be carried over into another. */
  function accountChanged(side: "from" | "to", id: string) {
    const was = currencyOf(props.defaults[side === "from" ? "fromAccountId" : "toAccountId"]);
    const now = currencyOf(id);
    if (!editing) return;
    const fields =
      side === "from" ? (["amount", "feeAmount"] as const) : (["receivedAmount"] as const);
    for (const field of fields) {
      if (now !== was) form.setValue(field, "");
      else if (!form.getValues(field)) form.setValue(field, props.defaults[field]);
    }
  }

  const submit = form.handleSubmit(async (values) => {
    setError(undefined);
    const fee = values.feeAmount.trim();
    const body = {
      date: values.date,
      fromAccountId: values.fromAccountId,
      toAccountId: values.toAccountId,
      amount: values.amount.trim(),
      receivedAmount: exchange ? values.receivedAmount.trim() : null,
      feeAmount: fee || null,
      feeCategoryId: fee ? values.feeCategoryId : null,
      notes: values.notes,
    };
    const result = await mutateAsync(
      editing
        ? { method: "PATCH", path: `/api/v1/transfers/${props.transferId}`, body }
        : { method: "POST", path: "/api/v1/transfers", body: { ...body, idempotencyKey } },
    );
    if (result.ok) {
      setSaved(true);
      toast.success(editing ? "Changes saved" : "Transfer saved");
      router.push("/transactions");
      router.refresh();
      return;
    }
    // The only conflict a new transfer can have: its key already recorded something else.
    if (result.status === 409) {
      return setError(
        "An earlier attempt was already saved. Check your transactions before adding it again.",
      );
    }
    const invalid = FIELDS.filter((field) => result.fields?.[field]);
    for (const field of invalid) form.setError(field, { message: result.fields![field] });
    if (invalid.length === 0) setError(result.message);
  });

  const accountSelect = (side: "from" | "to") => {
    const field = side === "from" ? "fromAccountId" : "toAccountId";
    return (
      <Select
        label={side === "from" ? "From" : "To"}
        error={errors[field]?.message}
        {...form.register(field, { onChange: (e) => accountChanged(side, e.target.value) })}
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
    );
  };

  return (
    <form method="post" onSubmit={submit} noValidate>
      <ReadyFieldset className="space-y-4">
        {error && <Notice tone="error">{error}</Notice>}
        {accountSelect("from")}
        {accountSelect("to")}
        <Input
          label={from ? `Amount (${from})` : "Amount"}
          inputMode="decimal"
          placeholder="0"
          autoComplete="off"
          error={errors.amount?.message}
          {...form.register("amount")}
        />
        {exchange && (
          <Input
            label={`Amount received (${to})`}
            inputMode="decimal"
            autoComplete="off"
            hint="What actually arrived, after the exchange"
            error={errors.receivedAmount?.message}
            {...form.register("receivedAmount")}
          />
        )}
        <DatePicker
          label="Date"
          max={props.today}
          value={date}
          error={errors.date?.message}
          onChange={(value) => form.setValue("date", value, { shouldValidate: true })}
        />
        <Input
          label="Fee (optional)"
          inputMode="decimal"
          autoComplete="off"
          hint="Taken from the sending account, on top of the amount. Counts as spending."
          error={errors.feeAmount?.message}
          {...form.register("feeAmount")}
        />
        {feeAmount.trim() && (
          <Select
            label="Fee category"
            error={errors.feeCategoryId?.message}
            {...form.register("feeCategoryId")}
          >
            <option value="" disabled>
              Choose a category
            </option>
            {props.categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.label}
              </option>
            ))}
          </Select>
        )}
        <Input label="Notes (optional)" error={errors.notes?.message} {...form.register("notes")} />
        <div className="flex justify-end gap-2">
          <Link href="/transactions" className={buttonClass("secondary")}>
            Cancel
          </Link>
          <Button type="submit" disabled={isSubmitting || saved}>
            {editing ? "Save changes" : "Save"}
          </Button>
        </div>
      </ReadyFieldset>
    </form>
  );
}
