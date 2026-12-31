"use client";

import { AddTransaction } from "@/components/dialogs/content";
import { DialogLink } from "@/components/ui/form-dialog";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChartColumn,
  ChartPie,
  CircleCheck,
  CircleDashed,
  PiggyBank,
  Plus,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";
import { AccountIcon } from "@/components/accounts/account-icon";
import { BudgetSummary } from "@/components/budgets/budget-summary";
import { CashFlowChart, NetWorthChart } from "@/components/dashboard/charts";
import { ConversionNote } from "@/components/rates/conversion-note";
import { ConvertedBalance } from "@/components/rates/converted-balance";
import { SpendingBreakdown } from "@/components/dashboard/spending-breakdown";
import { GoalsPanel } from "@/components/goals/goals-panel";
import { DuePanel } from "@/components/recurring/due-panel";
import { TransactionRows } from "@/components/transactions/transaction-list";
import { buttonClass } from "@/components/ui/button";
import { Card, Panel } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Money } from "@/components/ui/money";
import { PageHeader } from "@/components/ui/page-header";
import { LoadError } from "@/components/ui/query-state";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useAccounts,
  useActivity,
  useBudgets,
  useCategories,
  useOverview,
  useSummary,
} from "@/lib/api/hooks";
import { formatMonth } from "@/lib/format-date";
import { fromDecimalString, toDecimalString, type NumberFormat } from "@/lib/money/format";

const more = "text-sm text-primary underline";

export function DashboardView({ numberFormat }: { numberFormat: NumberFormat }) {
  const summary = useSummary();
  const overview = useOverview();
  const accounts = useAccounts();
  const categories = useCategories();
  const latest = useActivity({ limit: 5 });
  const budgets = useBudgets();
  const queries = [summary, overview, accounts, categories, latest, budgets];

  if (queries.some((q) => q.isError)) {
    return (
      <div className="space-y-6">
        <PageHeader title="Dashboard" />
        <LoadError retry={() => queries.forEach((q) => void q.refetch())} />
      </div>
    );
  }
  if (
    !summary.data ||
    !overview.data ||
    !accounts.data ||
    !categories.data ||
    !latest.data ||
    !budgets.data
  ) {
    return (
      <div className="space-y-6">
        <PageHeader title="Dashboard" />
        <div aria-busy className="grid gap-4 sm:grid-cols-3">
          <span className="sr-only">Loading</span>
          <Skeleton className="h-40 rounded-card sm:col-span-3" />
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28 rounded-card" />
          ))}
          <Skeleton className="h-72 rounded-card sm:col-span-3" />
        </div>
      </div>
    );
  }

  const { currency, months, netWorth, spending, month } = overview.data;
  const money = (value: string, className?: string) => (
    <Money value={value} currency={currency} numberFormat={numberFormat} className={className} />
  );
  const now = months.at(-1)!;
  const before = months.at(-2);
  const difference = (m: { income: string; expense: string }) =>
    toDecimalString(fromDecimalString(m.income) - fromDecimalString(m.expense), currency);
  const tiles = [
    { label: "Income", icon: ArrowDownLeft, value: now.income, last: before?.income },
    { label: "Spent", icon: ArrowUpRight, value: now.expense, last: before?.expense },
    {
      label: "Left over",
      icon: PiggyBank,
      value: difference(now),
      last: before && difference(before),
    },
  ];
  const steps = [
    { label: "Create your vault", done: true },
    {
      label: "Add your accounts and opening balances",
      done: accounts.data.length > 0,
      href: "/accounts",
    },
    {
      label: "Set up your categories",
      done: categories.data.length > 0,
      href: "/settings/categories",
    },
    {
      label: "Record your first transaction",
      done: latest.data.length > 0,
      href: "/transactions/new",
    },
  ];
  const active = accounts.data.filter((a) => !a.archived);
  const hasFlows = months.some((m) => Number(m.income) !== 0 || Number(m.expense) !== 0);

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" description={formatMonth(month, true)}>
        {accounts.data.length > 0 && (
          <DialogLink
            href="/transactions/new"
            className={buttonClass()}
            dialog={{ title: "Add transaction", content: <AddTransaction /> }}
          >
            <Plus aria-hidden />
            Add transaction
          </DialogLink>
        )}
      </PageHeader>

      {steps.some((step) => !step.done) && (
        <Panel title="Getting started">
          <ul className="grid gap-3 sm:grid-cols-2">
            {steps.map((step) => (
              <li key={step.label} className="flex items-center gap-3 text-sm">
                {step.done ? (
                  <CircleCheck aria-label="Done" className="size-5 shrink-0 text-income" />
                ) : (
                  <CircleDashed
                    aria-label="Not done yet"
                    className="size-5 shrink-0 text-muted-foreground"
                  />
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
        </Panel>
      )}

      <section
        aria-label="Net worth"
        className="rounded-card bg-linear-to-br from-(--hero-from) to-(--hero-to) p-6 text-white shadow-(--shadow-card) sm:p-8"
      >
        <p className="text-sm text-white/80">Net worth</p>
        <p className="mt-1 font-display text-4xl font-semibold tracking-tight sm:text-5xl">
          {/* White even when negative: the minus sign says it, and red fails on this colour. */}
          {money(summary.data.netWorth, "text-white!")}
        </p>
        <dl className="mt-6 flex flex-wrap gap-x-10 gap-y-3 text-sm">
          {(["assets", "liabilities"] as const).map((key) => (
            <div key={key}>
              <dt className="text-white/80">{key === "assets" ? "Assets" : "Debts"}</dt>
              <dd className="font-display text-lg font-semibold">
                {money(summary.data[key], "text-white!")}
              </dd>
            </div>
          ))}
        </dl>
        {summary.data.otherCurrencies.length > 0 && (
          <div className="mt-5 border-t border-white/25 pt-3 text-sm">
            <p className="text-white/80">Not included, for want of an exchange rate:</p>
            <ul className="flex flex-wrap gap-x-6">
              {summary.data.otherCurrencies.map((other) => (
                <li key={other.currency}>
                  {other.currency}:{" "}
                  <Money
                    value={other.balance}
                    currency={other.currency}
                    numberFormat={numberFormat}
                    className="text-white!"
                  />{" "}
                  <Link href={`/settings/rates?currency=${other.currency}`} className="underline">
                    Set a rate<span className="sr-only"> for {other.currency}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        <ConversionNote converted={summary.data.converted} />
      </section>

      <dl aria-label="This month" className="grid gap-4 sm:grid-cols-3">
        {tiles.map(({ label, icon: Icon, value, last }) => (
          <Card key={label} className="space-y-1">
            <dt className="flex items-center justify-between text-sm text-muted-foreground">
              {label} this month
              <Icon aria-hidden className="size-4" />
            </dt>
            <dd className="font-display text-2xl font-semibold">{money(value)}</dd>
            {label === "Left over" && now.savingsRate !== null && (
              <dd className="text-xs text-muted-foreground">Savings rate: {now.savingsRate}%</dd>
            )}
            {last !== undefined && (
              <dd className="text-xs text-muted-foreground">Last month: {money(last)}</dd>
            )}
          </Card>
        ))}
      </dl>

      {overview.data.otherCurrencies.length > 0 && (
        <p className="text-sm text-muted-foreground">
          No exchange rate for {overview.data.otherCurrencies.join(", ")} on some days, so the
          figures and charts leave it out on those days.{" "}
          <Link href="/settings/rates" className="text-primary underline">
            Exchange rates
          </Link>
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-5">
        <Panel
          title="Income and spending"
          description="The last six months"
          action={
            <Link href="/reports" className={more}>
              Full report
            </Link>
          }
          className="lg:col-span-3"
        >
          {hasFlows ? (
            <CashFlowChart
              points={months.map((m) => ({ ...m, date: `${m.month}-01` }))}
              granularity="month"
              currency={currency}
              numberFormat={numberFormat}
            />
          ) : (
            <EmptyState
              icon={ChartColumn}
              message="Record income or spending and your months will be compared here."
            />
          )}
        </Panel>
        <Panel title="Where the money went" description="This month" className="lg:col-span-2">
          {spending.length ? (
            <SpendingBreakdown overview={overview.data} numberFormat={numberFormat} />
          ) : (
            <EmptyState icon={ChartPie} message="Nothing spent this month yet." />
          )}
        </Panel>
        <DuePanel numberFormat={numberFormat} className="lg:col-span-5" />
        <GoalsPanel numberFormat={numberFormat} className="lg:col-span-5" />
        <Panel
          title="Budgets"
          description="This budget month"
          className="lg:col-span-5"
          action={
            <Link href="/budgets" className={more}>
              {budgets.data.budgets.length ? "All budgets" : "Set budgets"}
            </Link>
          }
        >
          <BudgetSummary data={budgets.data} numberFormat={numberFormat} />
        </Panel>
        <Panel title="Net worth over time" description="Up to six months" className="lg:col-span-5">
          {netWorth.length > 1 ? (
            <NetWorthChart points={netWorth} currency={currency} numberFormat={numberFormat} />
          ) : (
            <EmptyState
              icon={TrendingUp}
              message="The trend appears once your accounts have more than a day of history."
            />
          )}
        </Panel>
        <Panel
          title="Recent transactions"
          className="lg:col-span-3"
          action={
            <Link href="/transactions" className={more}>
              See all
            </Link>
          }
        >
          {latest.data.length ? (
            <div className="-mx-4 sm:-mx-5">
              <TransactionRows
                transactions={latest.data}
                accounts={accounts.data}
                categories={categories.data}
                numberFormat={numberFormat}
              />
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Nothing recorded yet.</p>
          )}
        </Panel>
        <Panel
          title="Your accounts"
          className="lg:col-span-2"
          action={
            <Link href="/accounts" className={more}>
              {active.length > 5 ? `All ${active.length}` : "Manage"}
            </Link>
          }
        >
          {active.length ? (
            <ul className="space-y-3">
              {active.slice(0, 5).map((account) => (
                <li key={account.id} className="flex items-center gap-3">
                  <AccountIcon type={account.type} />
                  <span className="min-w-0 flex-1 truncate text-sm">{account.name}</span>
                  <span className="flex max-w-[55%] flex-col items-end text-right">
                    <Money
                      value={account.balance}
                      currency={account.currency}
                      numberFormat={numberFormat}
                      className="text-sm font-semibold"
                    />
                    <ConvertedBalance accountId={account.id} numberFormat={numberFormat} />
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No accounts yet.</p>
          )}
        </Panel>
      </div>
    </div>
  );
}
