"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { Combobox, Input, Select } from "@/components/ui/field";
import type { Account, Category } from "@/lib/api/hooks";
import { CURRENCY_OPTIONS } from "@/lib/money/currencies";

export const FILTER_KEYS = [
  "type",
  "accountId",
  "categoryId",
  "from",
  "to",
  "currency",
  "minAmount",
  "maxAmount",
] as const;

export type Change = (values: Record<string, string>) => void;

/** Text that reaches the list shortly after typing stops, not on every key. */
export function DebouncedInput({
  value,
  onSettled,
  ...props
}: Omit<React.ComponentProps<typeof Input>, "value" | "onChange"> & {
  value: string;
  onSettled: (value: string) => void;
}) {
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  // The value can also change from outside, such as when filters are cleared.
  if (value !== seen) {
    setSeen(value);
    if (value !== text.trim()) setText(value);
  }

  useEffect(() => {
    if (text.trim() === value) return;
    const timer = setTimeout(() => onSettled(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text, value, onSettled]);

  return <Input {...props} value={text} onChange={(e) => setText(e.target.value)} />;
}

export function Filters(props: {
  params: URLSearchParams;
  change: Change;
  accounts: Account[];
  categories: Category[];
  today: string;
  errors: Record<string, string>;
}) {
  const { change, errors } = props;
  const value = (key: string) => props.params.get(key) ?? "";
  const currency = value("currency");
  const sort = `${value("sort") || "date"}-${value("order") || "desc"}`;

  return (
    <Card>
      <div role="group" aria-label="Filters" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Select
          label="Type"
          value={value("type")}
          onChange={(type) => change({ type })}
          options={[
            { value: "", label: "All types" },
            { value: "expense", label: "Expenses" },
            { value: "income", label: "Income" },
            { value: "transfer", label: "Transfers" },
          ]}
        />
        <Combobox
          label="Account"
          value={value("accountId")}
          onChange={(accountId) => change({ accountId })}
          options={[
            { value: "", label: "All accounts" },
            ...props.accounts.map((a) => ({ value: a.id, label: a.name })),
          ]}
        />
        <Combobox
          label="Category"
          value={value("categoryId")}
          onChange={(categoryId) => change({ categoryId })}
          options={[
            { value: "", label: "All categories" },
            ...(["expense", "income"] as const).flatMap((kind) =>
              props.categories
                .filter((c) => c.kind === kind)
                .map((c) => ({
                  value: c.id,
                  label: c.parentId ? `— ${c.name}` : c.name,
                  group: kind === "expense" ? "Expenses" : "Income",
                })),
            ),
          ]}
        />
        <Select
          label="Sort by"
          value={sort}
          error={errors.sort}
          hint={currency ? undefined : "Choose a currency to sort by amount"}
          onChange={(chosen) => {
            const [by, order] = chosen.split("-") as [string, string];
            change({ sort: by === "date" ? "" : by, order: order === "desc" ? "" : order });
          }}
          options={[
            { value: "date-desc", label: "Newest first" },
            { value: "date-asc", label: "Oldest first" },
            { value: "amount-desc", label: "Largest first", disabled: !currency },
            { value: "amount-asc", label: "Smallest first", disabled: !currency },
          ]}
        />
        <DatePicker
          label="From date"
          max={props.today}
          value={value("from")}
          error={errors.from}
          onChange={(from) => change({ from })}
        />
        <DatePicker
          label="To date"
          max={props.today}
          value={value("to")}
          error={errors.to}
          onChange={(to) => change({ to })}
        />
        <Combobox
          label="Currency"
          value={currency}
          onChange={(code) =>
            change(
              code
                ? { currency: code }
                : // Amounts mean nothing without one.
                  { currency: "", minAmount: "", maxAmount: "", sort: "", order: "" },
            )
          }
          options={[{ value: "", label: "Any currency" }, ...CURRENCY_OPTIONS]}
        />
        <div className="grid grid-cols-2 gap-2">
          {(["minAmount", "maxAmount"] as const).map((key) => (
            <DebouncedInput
              key={key}
              label={key === "minAmount" ? "Min amount" : "Max amount"}
              inputMode="decimal"
              disabled={!currency}
              value={value(key)}
              error={errors[key]}
              onSettled={(text) => change({ [key]: text })}
            />
          ))}
        </div>
      </div>
    </Card>
  );
}
