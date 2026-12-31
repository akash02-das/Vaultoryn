"use client";

import { ChevronLeft, ChevronRight, Copy, Pencil, Plus, Target } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { BudgetForm } from "@/components/budgets/budget-form";
import { Progress, STATUS_LABEL } from "@/components/budgets/progress";
import { StartDay } from "@/components/budgets/start-day";
import { CategoryGlyph } from "@/components/categories/appearance";
import { Button, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { useOpenDialog } from "@/components/ui/form-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Money } from "@/components/ui/money";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { ListSkeleton, LoadError } from "@/components/ui/query-state";
import { useApiMutation, useBudgets, useCategories, type Budget } from "@/lib/api/hooks";
import { formatDate, formatDay, formatMonth } from "@/lib/format-date";
import { fromDecimalString, type NumberFormat } from "@/lib/money/format";
import { shiftMonth } from "@/modules/budgets/periods";

export function BudgetsView(props: {
  month?: string;
  startDay: number;
  numberFormat: NumberFormat;
}) {
  const budgets = useBudgets(props.month);
  const categories = useCategories();
  const { mutateAsync, isPending } = useApiMutation<{ copied: number }>();
  const openDialog = useOpenDialog();
  const [error, setError] = useState<string>();
  const data = budgets.data;

  if (budgets.isError || categories.isError) {
    return (
      <div className="space-y-6">
        <PageHeader title="Budgets" />
        <LoadError
          retry={() => {
            void budgets.refetch();
            void categories.refetch();
          }}
        />
      </div>
    );
  }
  if (!data || !categories.data) {
    return (
      <div className="space-y-6">
        <PageHeader title="Budgets" />
        <ListSkeleton />
      </div>
    );
  }

  const money = (value: string) => (
    <Money value={value} currency={data.currency} numberFormat={props.numberFormat} />
  );
  const { period, totals } = data;
  // Without one, the form adds a new budget.
  const openForm = (editing?: Budget) =>
    openDialog({
      title: editing ? `Edit ${editing.name}` : "Add a budget",
      content: (
        <BudgetForm
          month={data.month}
          currency={data.currency}
          categories={categories.data}
          budgets={data.budgets}
          editing={editing}
        />
      ),
    });
  const available = fromDecimalString(totals.limit) + fromDecimalString(totals.carried);
  const spent = fromDecimalString(totals.spent);
  const percent = available > 0n && spent > 0n ? Number((spent * 100n) / available) : 0;
  const status = spent > available ? "over" : percent >= 80 ? "near" : "ok";

  async function copy() {
    setError(undefined);
    const result = await mutateAsync({
      method: "POST",
      path: "/api/v1/budgets/copy",
      body: { month: data!.month },
    });
    if (!result.ok) setError(result.message);
    else if (result.data.copied) toast.success(`Copied ${result.data.copied} from last month`);
    else toast.info("Nothing new to copy from last month");
  }

  async function remove(budget: Budget) {
    setError(undefined);
    const result = await mutateAsync({ method: "DELETE", path: `/api/v1/budgets/${budget.id}` });
    if (result.ok) toast.success("Budget removed");
    else setError(result.message);
  }

  const step = (by: number) => `/budgets?month=${shiftMonth(data.month, by)}`;

  return (
    <div className="space-y-6">
      <PageHeader title="Budgets" description="Monthly limits, and how you are doing.">
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={isPending} onClick={copy}>
            <Copy aria-hidden />
            Copy last month
          </Button>
          <Button onClick={() => openForm()}>
            <Plus aria-hidden />
            New budget
          </Button>
        </div>
      </PageHeader>

      <nav aria-label="Budget month" className="flex items-center justify-between gap-3">
        <Link href={step(-1)} className={buttonClass("secondary")}>
          <ChevronLeft aria-hidden />
          <span className="sr-only">Previous month</span>
        </Link>
        <div className="min-w-0 text-center">
          <h2 className="font-display text-lg font-semibold">{formatMonth(data.month, true)}</h2>
          <p className="text-sm text-muted-foreground">
            {formatDay(period.from)} – {formatDate(period.to)}
            {period.state === "current" &&
              ` · ${period.daysLeft} ${period.daysLeft === 1 ? "day" : "days"} left`}
          </p>
        </div>
        <Link href={step(1)} className={buttonClass("secondary")}>
          <ChevronRight aria-hidden />
          <span className="sr-only">Next month</span>
        </Link>
      </nav>

      {error && <Notice tone="error">{error}</Notice>}
      {data.missingCurrencies.length > 0 && (
        <Notice tone="info">
          No exchange rate for {data.missingCurrencies.join(", ")}, so these figures are incomplete.{" "}
          <Link href="/settings/rates" className="text-primary underline">
            Exchange rates
          </Link>
        </Notice>
      )}

      {data.budgets.length > 0 && (
        <section aria-label="Month total">
          <Card className="space-y-4">
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {(
                [
                  ["Budgeted", totals.limit],
                  ["Spent", totals.spent],
                  ["Remaining", totals.remaining],
                ] as const
              ).map(([label, value]) => (
                <div key={label}>
                  <dt className="text-sm text-muted-foreground">{label}</dt>
                  <dd className="font-display text-2xl font-semibold">{money(value)}</dd>
                </div>
              ))}
            </dl>
            <Progress label="All budgets" percent={percent} status={status} />
            {fromDecimalString(totals.carried) > 0n && (
              <p className="text-sm text-muted-foreground">
                Remaining includes {money(totals.carried)} carried over.
              </p>
            )}
            {fromDecimalString(totals.unbudgetedSpent) !== 0n && (
              <p className="text-sm text-muted-foreground">
                Also spent without a budget: {money(totals.unbudgetedSpent)}
              </p>
            )}
          </Card>
        </section>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0">
          {data.budgets.length === 0 ? (
            <Card>
              <EmptyState
                icon={Target}
                message="No budgets for this month. Add a limit for a category, or copy last month's."
              />
            </Card>
          ) : (
            <Card className="p-0 sm:p-0">
              <ul aria-label="Category budgets" className="divide-y divide-border">
                {data.budgets.map((budget) => (
                  <li key={budget.id} className="space-y-2 px-4 py-4 sm:px-5">
                    <div className="flex items-center gap-3">
                      <CategoryGlyph icon={budget.icon} color={budget.color} />
                      <h3 className="min-w-0 flex-1 text-sm font-medium break-words">
                        {budget.name}
                        {budget.archived && (
                          <span className="ml-2 text-xs font-normal text-muted-foreground">
                            Archived
                          </span>
                        )}
                      </h3>
                      {budget.status && (
                        <span
                          className={`text-xs font-medium ${
                            budget.status === "over"
                              ? "text-expense"
                              : budget.status === "near"
                                ? "text-warning"
                                : "text-muted-foreground"
                          }`}
                        >
                          {STATUS_LABEL[budget.status]}
                        </span>
                      )}
                    </div>
                    {budget.limit !== null && (
                      <Progress
                        label={budget.name}
                        percent={budget.percent ?? 0}
                        status={budget.status}
                      />
                    )}
                    <p className="text-sm text-muted-foreground">
                      {money(budget.spent)} spent of{" "}
                      {budget.limit === null ? (
                        <Money
                          value={budget.amount}
                          currency={budget.currency}
                          numberFormat={props.numberFormat}
                        />
                      ) : (
                        money(budget.limit)
                      )}
                      {budget.remaining !== null &&
                        (budget.status === "over" ? (
                          <> · {money(budget.remaining.replace("-", ""))} over</>
                        ) : (
                          <> · {money(budget.remaining)} remaining</>
                        ))}
                      {fromDecimalString(budget.carried) > 0n && (
                        <> · includes {money(budget.carried)} carried over</>
                      )}
                    </p>
                    <div className="flex justify-end gap-2">
                      <Button variant="secondary" onClick={() => openForm(budget)}>
                        <Pencil aria-hidden />
                        Edit<span className="sr-only"> {budget.name}</span>
                      </Button>
                      <ConfirmButton
                        destructive
                        label="Remove"
                        title={`Remove the ${budget.name} budget?`}
                        message="Only this month's limit is removed. Your transactions are not touched."
                        disabled={isPending}
                        onConfirm={() => void remove(budget)}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
        <div className="min-w-0 space-y-6">
          <StartDay key={props.startDay} current={props.startDay} />
        </div>
      </div>
    </div>
  );
}
