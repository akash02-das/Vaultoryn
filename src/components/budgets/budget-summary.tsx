import { Target } from "lucide-react";
import { Progress, STATUS_LABEL } from "@/components/budgets/progress";
import { EmptyState } from "@/components/ui/empty-state";
import { Money } from "@/components/ui/money";
import type { Budgets } from "@/lib/api/hooks";
import type { NumberFormat } from "@/lib/money/format";

/** The dashboard's short view: the budgets closest to, or past, their limits. */
export function BudgetSummary({
  data,
  numberFormat,
}: {
  data: Budgets;
  numberFormat: NumberFormat;
}) {
  const closest = [...data.budgets]
    .filter((b) => b.status !== null)
    .sort((a, b) => (b.percent ?? 0) - (a.percent ?? 0))
    .slice(0, 4);
  if (!closest.length) {
    return (
      <EmptyState icon={Target} message="Set a monthly limit to see whether you are on track." />
    );
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {closest.map((budget) => (
        <li key={budget.id} className="min-w-0 space-y-1.5 text-sm">
          <div className="flex flex-wrap justify-between gap-x-3">
            <span className="font-medium break-words">{budget.name}</span>
            <span className="text-muted-foreground">
              <Money value={budget.spent} currency={data.currency} numberFormat={numberFormat} />
              {" of "}
              <Money value={budget.limit!} currency={data.currency} numberFormat={numberFormat} />
            </span>
          </div>
          <Progress label={budget.name} percent={budget.percent ?? 0} status={budget.status} />
          {budget.status !== "ok" && (
            <p className={budget.status === "over" ? "text-expense" : "text-warning"}>
              {STATUS_LABEL[budget.status!]}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}
