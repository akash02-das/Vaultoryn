"use client";

import { AddGoal } from "@/components/dialogs/content";
import { DialogLink } from "@/components/ui/form-dialog";
import { PiggyBank, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { GOAL_STATUS, GoalFigures } from "@/components/goals/goal-figures";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Money } from "@/components/ui/money";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { ListSkeleton, LoadError } from "@/components/ui/query-state";
import { useGoals, type Goal } from "@/lib/api/hooks";
import type { NumberFormat } from "@/lib/money/format";

export function GoalsView({ numberFormat }: { numberFormat: NumberFormat }) {
  const [showArchived, setShowArchived] = useState(false);
  const goals = useGoals(true);
  const header = (
    <PageHeader title="Savings goals" description="What you are saving for.">
      <DialogLink
        href="/goals/new"
        dialog={{ title: "Add goal", content: <AddGoal /> }}
        className={buttonClass()}
      >
        <Plus aria-hidden />
        Add goal
      </DialogLink>
    </PageHeader>
  );
  if (goals.isError) {
    return (
      <div className="space-y-6">
        {header}
        <LoadError retry={() => void goals.refetch()} />
      </div>
    );
  }
  if (!goals.data) {
    return (
      <div className="space-y-6">
        {header}
        <ListSkeleton />
      </div>
    );
  }

  const { totals, missingCurrencies } = goals.data;
  const active = goals.data.goals.filter((g) => !g.archived);
  const archived = goals.data.goals.filter((g) => g.archived);
  const money = (value: string) => (
    <Money value={value} currency={totals.currency} numberFormat={numberFormat} />
  );
  const cards = (label: string, list: Goal[]) => (
    <ul aria-label={label} className="grid items-start gap-4 md:grid-cols-2">
      {list.map((goal) => (
        <li key={goal.id} className="min-w-0">
          <Card className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <h2 className="min-w-0 font-display text-base font-semibold break-words">
                <Link href={`/goals/${goal.id}`} className="hover:text-primary hover:underline">
                  {goal.name}
                </Link>
              </h2>
              {goal.status && GOAL_STATUS[goal.status] && (
                <span
                  className={`shrink-0 text-xs font-medium ${goal.status === "reached" ? "text-income" : "text-warning"}`}
                >
                  {GOAL_STATUS[goal.status]}
                </span>
              )}
            </div>
            <GoalFigures goal={goal} numberFormat={numberFormat} />
          </Card>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="space-y-6">
      {header}
      {missingCurrencies.length > 0 && (
        <Notice tone="info">
          No exchange rate for {missingCurrencies.join(", ")}, so these figures are incomplete.{" "}
          <Link href="/settings/rates" className="text-primary underline">
            Exchange rates
          </Link>
        </Notice>
      )}
      {active.some((g) => g.monthly !== null) && (
        <section aria-label="This month">
          <Card>
            <dl className="grid gap-3 sm:grid-cols-2">
              <div>
                <dt className="text-sm text-muted-foreground">To set aside each month</dt>
                <dd className="font-display text-2xl font-semibold">{money(totals.monthly)}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Still to do this month</dt>
                <dd className="font-display text-2xl font-semibold">
                  {money(totals.stillThisMonth)}
                </dd>
              </div>
            </dl>
          </Card>
        </section>
      )}
      {active.length ? (
        cards("Goals", active)
      ) : (
        <Card>
          <EmptyState
            icon={PiggyBank}
            message="No goals yet. Set a target and see how much to put aside each month."
          />
        </Card>
      )}
      {archived.length > 0 && (
        <section className="space-y-3">
          <button
            type="button"
            aria-expanded={showArchived}
            onClick={() => setShowArchived(!showArchived)}
            className="text-sm text-primary underline"
          >
            {showArchived ? "Hide" : "Show"} archived ({archived.length})
          </button>
          {showArchived && cards("Archived goals", archived)}
        </section>
      )}
    </div>
  );
}
