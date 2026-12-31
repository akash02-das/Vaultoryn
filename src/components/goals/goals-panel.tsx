"use client";

import { PiggyBank } from "lucide-react";
import Link from "next/link";
import { GoalFigures } from "@/components/goals/goal-figures";
import { Panel } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Notice } from "@/components/ui/notice";
import { Skeleton } from "@/components/ui/skeleton";
import { useGoals } from "@/lib/api/hooks";
import type { NumberFormat } from "@/lib/money/format";

const SHOWN = 4;

/** The goals due soonest that are not yet reached, for the dashboard. */
export function GoalsPanel(props: { numberFormat: NumberFormat; className?: string }) {
  const goals = useGoals();
  const open = goals.data?.goals.filter((g) => g.status !== "reached") ?? [];
  const reached = (goals.data?.goals.length ?? 0) - open.length;

  return (
    <Panel
      title="Savings goals"
      className={props.className}
      action={
        <Link href="/goals" className="text-sm text-primary underline">
          {goals.data?.goals.length ? "All goals" : "Set a goal"}
        </Link>
      }
    >
      {goals.isError ? (
        <Notice tone="error">Could not load this. Check your connection.</Notice>
      ) : !goals.data ? (
        <Skeleton aria-label="Loading" className="h-20" />
      ) : open.length === 0 ? (
        <EmptyState
          icon={PiggyBank}
          message={
            reached ? "Every goal is reached." : "Saving for something? Set a goal to track it."
          }
        />
      ) : (
        <ul aria-label="Savings goals" className="grid gap-4 sm:grid-cols-2">
          {open.slice(0, SHOWN).map((goal) => (
            <li key={goal.id} className="min-w-0 space-y-1.5">
              <Link
                href={`/goals/${goal.id}`}
                className="text-sm font-medium break-words hover:text-primary hover:underline"
              >
                {goal.name}
              </Link>
              <GoalFigures goal={goal} numberFormat={props.numberFormat} />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
