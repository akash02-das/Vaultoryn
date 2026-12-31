"use client";

import { useState } from "react";
import { toast } from "sonner";
import { TypeIcon } from "@/components/recurring/type-icon";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/field";
import { Money } from "@/components/ui/money";
import { Notice } from "@/components/ui/notice";
import { useApiMutation, type Due } from "@/lib/api/hooks";
import { formatDate } from "@/lib/format-date";
import type { NumberFormat } from "@/lib/money/format";

/** One due date of a rule, waiting or still to come, with what can be done about it. */
export function DueItem({
  item,
  today,
  accountName,
  numberFormat,
}: {
  item: Due;
  today: string;
  accountName: (id: string) => string;
  numberFormat: NumberFormat;
}) {
  const { mutateAsync, isPending } = useApiMutation();
  const [changing, setChanging] = useState(false);
  const [error, setError] = useState<string>();
  const waiting = item.dueDate <= today;
  const exchange = item.receivedCurrency !== null && item.receivedCurrency !== item.currency;
  // Filled afresh each time, as the rule may have changed since.
  const current = () => ({
    date: waiting ? item.dueDate : today,
    amount: item.amount,
    receivedAmount: item.receivedAmount ?? "",
    feeAmount: item.feeAmount ?? "",
  });
  const [values, setValues] = useState(current);
  const change = () => {
    setValues(current());
    setChanging(true);
  };
  const set = (field: keyof typeof values) => (value: string) =>
    setValues((before) => ({ ...before, [field]: value }));
  // Says which row a button belongs to.
  const which = (
    <span className="sr-only">
      {" "}
      {item.name}, {formatDate(item.dueDate)}
    </span>
  );

  async function send(action: "confirm" | "skip", extra: object = {}) {
    setError(undefined);
    const result = await mutateAsync({
      method: "POST",
      path: `/api/v1/recurring/${item.ruleId}/${action}`,
      body: { dueDate: item.dueDate, ...extra },
    });
    if (!result.ok) return setError(Object.values(result.fields ?? {})[0] ?? result.message);
    toast.success(action === "confirm" ? `${item.name} recorded` : `${item.name} skipped`);
  }

  const changed = () =>
    send("confirm", {
      date: values.date,
      amount: values.amount.trim(),
      ...(exchange && { receivedAmount: values.receivedAmount.trim() }),
      ...(item.feeAmount !== null && { feeAmount: values.feeAmount.trim() }),
    });

  return (
    <li className="space-y-3 px-4 py-4 sm:px-5">
      <div className="flex items-start gap-3">
        <TypeIcon type={item.type} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium break-words">{item.name}</p>
          <p className="text-xs break-words text-muted-foreground">
            {item.dueDate === today ? "Today" : formatDate(item.dueDate)}
            {item.dueDate < today && " · Overdue"}
            {" · "}
            {accountName(item.accountId)}
            {item.toAccountId && ` to ${accountName(item.toAccountId)}`}
            {item.autoPost && !item.problem && !waiting && " · Automatic"}
          </p>
        </div>
        <Money
          value={item.amount}
          currency={item.currency}
          numberFormat={numberFormat}
          className="text-right text-sm font-semibold"
        />
      </div>
      {item.problem && <Notice tone="info">Not recorded automatically: {item.problem}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      {changing ? (
        <form
          method="post"
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void changed();
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label={`Amount (${item.currency})`}
              inputMode="decimal"
              autoComplete="off"
              autoFocus
              value={values.amount}
              onChange={(e) => set("amount")(e.target.value)}
            />
            <DatePicker label="Date" max={today} value={values.date} onChange={set("date")} />
            {exchange && (
              <Input
                label={`Amount received (${item.receivedCurrency})`}
                inputMode="decimal"
                autoComplete="off"
                value={values.receivedAmount}
                onChange={(e) => set("receivedAmount")(e.target.value)}
              />
            )}
            {item.feeAmount !== null && (
              <Input
                label={`Fee (${item.currency})`}
                inputMode="decimal"
                autoComplete="off"
                value={values.feeAmount}
                onChange={(e) => set("feeAmount")(e.target.value)}
              />
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setChanging(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              Record this
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" disabled={isPending} onClick={() => void send("skip")}>
            Skip{which}
          </Button>
          <Button variant="secondary" disabled={isPending} onClick={change}>
            Change{which}
          </Button>
          <Button
            variant={waiting ? "primary" : "secondary"}
            disabled={isPending}
            // A transfer between currencies needs to know what arrived.
            onClick={() => (exchange ? change() : void send("confirm"))}
          >
            {waiting ? "Record" : "Record early"}
            {which}
          </Button>
        </div>
      )}
    </li>
  );
}
