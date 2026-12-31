"use client";

import { AddRule } from "@/components/dialogs/content";
import { DialogLink } from "@/components/ui/form-dialog";
import { CalendarCheck, CalendarClock, Plus, Repeat } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { describeSchedule } from "@/components/recurring/describe";
import { DueItem } from "@/components/recurring/due-item";
import { TypeIcon } from "@/components/recurring/type-icon";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Select } from "@/components/ui/field";
import { Money } from "@/components/ui/money";
import { PageHeader } from "@/components/ui/page-header";
import { ListSkeleton, LoadError } from "@/components/ui/query-state";
import { useAccounts, useRules, useUpcoming, type Due } from "@/lib/api/hooks";
import { formatDate } from "@/lib/format-date";
import type { NumberFormat } from "@/lib/money/format";

export function RecurringView({ numberFormat }: { numberFormat: NumberFormat }) {
  const [days, setDays] = useState(30);
  const rules = useRules();
  const upcoming = useUpcoming(days);
  const accounts = useAccounts();
  const queries = [rules, upcoming, accounts];

  const header = (
    <PageHeader title="Recurring" description="Bills, salary and transfers that repeat.">
      <DialogLink
        href="/recurring/new"
        dialog={{ title: "Add recurring rule", content: <AddRule /> }}
        className={buttonClass()}
      >
        <Plus aria-hidden />
        Add rule
      </DialogLink>
    </PageHeader>
  );
  if (queries.some((q) => q.isError)) {
    return (
      <div className="space-y-6">
        {header}
        <LoadError retry={() => queries.forEach((q) => void q.refetch())} />
      </div>
    );
  }
  if (!rules.data || !upcoming.data || !accounts.data) {
    return (
      <div className="space-y-6">
        {header}
        <ListSkeleton />
      </div>
    );
  }
  if (rules.data.length === 0) {
    return (
      <div className="space-y-6">
        {header}
        <Card>
          <EmptyState
            icon={Repeat}
            message="No rules yet. Add your rent, salary or a monthly saving, and it will appear here when due."
          />
        </Card>
      </div>
    );
  }

  const { today, due, upcoming: later } = upcoming.data;
  const accountName = (id: string) => accounts.data.find((a) => a.id === id)?.name ?? "";
  const list = (label: string, items: Due[]) => (
    <Card className="p-0 sm:p-0">
      <ul aria-label={label} className="divide-y divide-border">
        {items.map((item) => (
          <DueItem
            key={`${item.ruleId}:${item.dueDate}`}
            item={item}
            today={today}
            accountName={accountName}
            numberFormat={numberFormat}
          />
        ))}
      </ul>
    </Card>
  );

  return (
    <div className="space-y-6">
      {header}
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-6">
          <section className="space-y-3">
            <h2 className="font-display text-lg font-semibold">Waiting for you</h2>
            {due.length ? (
              list("Waiting for you", due)
            ) : (
              <Card>
                <EmptyState icon={CalendarCheck} message="Nothing is waiting." />
              </Card>
            )}
          </section>
          <section className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 className="font-display text-lg font-semibold">Coming up</h2>
              <Select
                label="Show"
                value={String(days)}
                onChange={(value) => setDays(Number(value))}
                options={[
                  { value: "30", label: "Next 30 days" },
                  { value: "92", label: "Next 3 months" },
                ]}
              />
            </div>
            {later.length ? (
              list("Coming up", later)
            ) : (
              <Card>
                <EmptyState icon={CalendarClock} message="Nothing due in this time." />
              </Card>
            )}
          </section>
        </div>
        <section className="min-w-0 space-y-3">
          <h2 className="font-display text-lg font-semibold">Rules</h2>
          <Card className="p-0 sm:p-0">
            <ul aria-label="Rules" className="divide-y divide-border">
              {rules.data.map((rule) => (
                <li key={rule.id}>
                  <Link
                    href={`/recurring/${rule.id}`}
                    className="flex items-start gap-3 px-4 py-4 transition-colors hover:bg-accent sm:px-5"
                  >
                    <TypeIcon type={rule.type} />
                    <span className="min-w-0 flex-1 space-y-0.5">
                      <span className="block text-sm font-medium break-words">{rule.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        {describeSchedule(rule)}
                        {rule.autoPost && " · Automatic"}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {rule.nextDate ? `Next: ${formatDate(rule.nextDate)}` : "Finished"}
                      </span>
                    </span>
                    <Money
                      value={rule.amount}
                      currency={rule.currency}
                      numberFormat={numberFormat}
                      className="text-right text-sm font-semibold"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      </div>
    </div>
  );
}
