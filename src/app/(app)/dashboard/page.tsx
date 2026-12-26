import { CircleCheck, CircleDashed } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { requireVault } from "@/lib/session";
import { listAccounts, summarizeAccounts } from "@/modules/accounts/service";
import { listCategories } from "@/modules/categories/service";
import { listTransactions } from "@/modules/transactions/service";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const { user, vault } = await requireVault();
  const [summary, accounts, categories, latest] = await Promise.all([
    summarizeAccounts(user.id),
    listAccounts(user.id, { includeArchived: true }),
    listCategories(user.id, { includeArchived: true }),
    listTransactions(user.id, { limit: 1 }),
  ]);
  const { numberFormat } = vault;
  const steps = [
    { label: "Create your vault", done: true },
    {
      label: "Add your accounts and opening balances",
      done: accounts.length > 0,
      href: "/accounts",
    },
    {
      label: "Set up your categories",
      done: categories.length > 0,
      href: "/settings/categories",
    },
    {
      label: "Record your first transaction",
      done: latest.length > 0,
      href: "/transactions/new",
    },
    { label: "Set a monthly budget", done: false },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-2xl font-semibold">Dashboard</h1>
        {accounts.length > 0 && (
          <Link href="/transactions/new" className={buttonClass()}>
            Add transaction
          </Link>
        )}
      </div>
      <Card>
        <p className="text-sm text-muted">Net worth</p>
        <p className="mt-1 font-display text-3xl font-semibold">
          <Money
            value={summary.netWorth}
            currency={summary.baseCurrency}
            numberFormat={numberFormat}
          />
        </p>
        <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2 text-sm">
          {(["assets", "liabilities"] as const).map((key) => (
            <div key={key}>
              <dt className="text-muted">{key === "assets" ? "Assets" : "Debts"}</dt>
              <dd>
                <Money
                  value={summary[key]}
                  currency={summary.baseCurrency}
                  numberFormat={numberFormat}
                />
              </dd>
            </div>
          ))}
        </dl>
        {summary.otherCurrencies.length > 0 && (
          <div className="mt-4 border-t border-border pt-3 text-sm">
            <p className="text-muted">Not included yet, until exchange rates arrive:</p>
            <ul>
              {summary.otherCurrencies.map((other) => (
                <li key={other.currency}>
                  {other.currency}:{" "}
                  <Money
                    value={other.balance}
                    currency={other.currency}
                    numberFormat={numberFormat}
                  />
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>
      <Card>
        <h2 className="mb-3 font-display text-lg font-semibold">Getting started</h2>
        <ul className="space-y-3">
          {steps.map((step) => (
            <li key={step.label} className="flex items-center gap-3 text-sm">
              {step.done ? (
                <CircleCheck aria-label="Done" className="size-5 shrink-0 text-income" />
              ) : (
                <CircleDashed aria-label="Not done yet" className="size-5 shrink-0 text-muted" />
              )}
              {step.href && !step.done ? (
                <Link href={step.href} className="text-primary underline">
                  {step.label}
                </Link>
              ) : (
                step.label
              )}
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-muted">Budgets arrive in a later phase.</p>
      </Card>
    </div>
  );
}
