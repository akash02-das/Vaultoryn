"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { Input, Select } from "@/components/ui/field";
import type { Account, Category } from "@/lib/api/hooks";
import { CURRENCIES, CURRENCY_CODES } from "@/lib/money/currencies";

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
          onChange={(e) => change({ type: e.target.value })}
        >
          <option value="">All types</option>
          <option value="expense">Expenses</option>
          <option value="income">Income</option>
          <option value="transfer">Transfers</option>
        </Select>
        <Select
          label="Account"
          value={value("accountId")}
          onChange={(e) => change({ accountId: e.target.value })}
        >
          <option value="">All accounts</option>
          {props.accounts.map((account) => (
            <option key={account.id} value={account.id}>
              {account.name}
            </option>
          ))}
        </Select>
        <Select
          label="Category"
          value={value("categoryId")}
          onChange={(e) => change({ categoryId: e.target.value })}
        >
          <option value="">All categories</option>
          {(["expense", "income"] as const).map((kind) => (
            <optgroup key={kind} label={kind === "expense" ? "Expenses" : "Income"}>
              {props.categories
                .filter((c) => c.kind === kind)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.parentId ? `— ${c.name}` : c.name}
                  </option>
                ))}
            </optgroup>
          ))}
        </Select>
        <Select
          label="Sort by"
          value={sort}
          error={errors.sort}
          hint={currency ? undefined : "Choose a currency to sort by amount"}
          onChange={(e) => {
            const [by, order] = e.target.value.split("-") as [string, string];
            change({ sort: by === "date" ? "" : by, order: order === "desc" ? "" : order });
          }}
        >
          <option value="date-desc">Newest first</option>
          <option value="date-asc">Oldest first</option>
          <option value="amount-desc" disabled={!currency}>
            Largest first
          </option>
          <option value="amount-asc" disabled={!currency}>
            Smallest first
          </option>
        </Select>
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
        <Select
          label="Currency"
          value={currency}
          onChange={(e) =>
            change(
              e.target.value
                ? { currency: e.target.value }
                : // Amounts mean nothing without one.
                  { currency: "", minAmount: "", maxAmount: "", sort: "", order: "" },
            )
          }
        >
          <option value="">Any currency</option>
          {CURRENCY_CODES.map((code) => (
            <option key={code} value={code}>
              {code}: {CURRENCIES[code].name}
            </option>
          ))}
        </Select>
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
