"use client";

import { Progress } from "@/components/budgets/progress";
import { Money } from "@/components/ui/money";
import type { Goal } from "@/lib/api/hooks";
import { formatDate } from "@/lib/format-date";
import { fromDecimalString, type NumberFormat } from "@/lib/money/format";

/** The words carry the state; the colour only repeats them. */
export const GOAL_STATUS = { reached: "Reached", overdue: "Past its date", active: null };

/** Progress towards one goal and what it asks for this month. */
export function GoalFigures({ goal, numberFormat }: { goal: Goal; numberFormat: NumberFormat }) {
  const money = (value: string) => (
    <Money value={value} currency={goal.currency} numberFormat={numberFormat} />
  );
  if (goal.saved === null) {
    return (
      <p className="text-sm text-muted-foreground">
        Target {money(goal.targetAmount)}. No exchange rate for the linked account, so progress
        cannot be shown.
      </p>
    );
  }
  return (
    <div className="space-y-1.5">
      <p className="flex flex-wrap justify-between gap-x-3 text-sm">
        <span>
          {money(goal.saved)} of {money(goal.targetAmount)}
        </span>
        <span className="text-muted-foreground">{goal.percent}%</span>
      </p>
      <Progress
        label={goal.name}
        percent={goal.percent!}
        status={goal.status === "reached" ? "reached" : goal.status === "overdue" ? "near" : "ok"}
        verb="saved"
      />
      <p className="text-sm text-muted-foreground">
        {goal.status === "reached" ? (
          "You have reached this goal."
        ) : (
          <>
            {money(goal.remaining!)} to go
            {goal.targetDate &&
              ` · ${goal.status === "overdue" ? "was due" : "by"} ${formatDate(goal.targetDate)}`}
          </>
        )}
      </p>
      {goal.monthly !== null && goal.status === "active" && (
        <p className="text-sm">
          Set aside <strong>{money(goal.monthly)}</strong> a month
          {fromDecimalString(goal.stillThisMonth!) === 0n ? (
            <span className="text-income"> · done for this month</span>
          ) : (
            <span className="text-muted-foreground">
              {" "}
              · {money(goal.stillThisMonth!)} still this month
            </span>
          )}
        </p>
      )}
    </div>
  );
}
