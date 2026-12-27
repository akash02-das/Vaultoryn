"use client";

import Link from "next/link";
import { useState } from "react";
import { ReadyFieldset } from "@/components/ui/ready-fieldset";
import { TransactionForm, type AccountOption, type CategoryOption } from "./transaction-form";
import { TransferForm } from "./transfer-form";

const TYPES = ["expense", "income", "transfer"] as const;
export type EntryType = (typeof TYPES)[number];

/** The add screen: one switch, and the form that goes with it. */
export function NewTransaction(props: {
  initialType: EntryType;
  accounts: AccountOption[];
  categories: CategoryOption[];
  today: string;
  accountId: string;
  toAccountId: string;
}) {
  const [type, setType] = useState(props.initialType);
  const { accounts, categories, today } = props;

  return (
    <div className="space-y-4">
      <ReadyFieldset className="grid grid-cols-3 gap-2">
        <legend className="sr-only">Type</legend>
        {TYPES.map((value) => (
          <label
            key={value}
            className="flex h-10 cursor-pointer items-center justify-center rounded-control border border-border text-sm font-medium capitalize transition-colors has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:outline-2"
          >
            <input
              type="radio"
              name="type"
              value={value}
              checked={type === value}
              onChange={() => setType(value)}
              className="sr-only"
            />
            {value}
          </label>
        ))}
      </ReadyFieldset>
      {type !== "transfer" ? (
        <TransactionForm
          type={type}
          accounts={accounts}
          categories={categories}
          today={today}
          defaults={{
            type,
            date: today,
            accountId: props.accountId,
            categoryId: "",
            amount: "",
            refund: false,
            originalCurrency: "",
            originalAmount: "",
            payee: "",
            notes: "",
          }}
        />
      ) : accounts.length < 2 ? (
        <p className="text-sm text-muted-foreground">
          A transfer needs two accounts.{" "}
          <Link href="/accounts/new" className="text-primary underline">
            Add another account
          </Link>
          .
        </p>
      ) : (
        <TransferForm
          accounts={accounts}
          categories={categories.filter((c) => c.kind === "expense")}
          today={today}
          defaults={{
            date: today,
            fromAccountId: props.toAccountId ? "" : props.accountId,
            toAccountId: props.toAccountId,
            amount: "",
            receivedAmount: "",
            feeAmount: "",
            feeCategoryId: "",
            notes: "",
          }}
        />
      )}
    </div>
  );
}
