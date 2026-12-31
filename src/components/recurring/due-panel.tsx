"use client";

import { Repeat } from "lucide-react";
import Link from "next/link";
import { DueItem } from "@/components/recurring/due-item";
import { Panel } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Notice } from "@/components/ui/notice";
import { Skeleton } from "@/components/ui/skeleton";
import { useAccounts, useUpcoming } from "@/lib/api/hooks";
import type { NumberFormat } from "@/lib/money/format";

const SHOWN = 5;

/** What is waiting and what comes in the next two weeks, for the dashboard. */
export function DuePanel(props: { numberFormat: NumberFormat; className?: string }) {
  const upcoming = useUpcoming(14);
  const accounts = useAccounts();
  const items = upcoming.data ? [...upcoming.data.due, ...upcoming.data.upcoming] : [];
  const accountName = (id: string) => accounts.data?.find((a) => a.id === id)?.name ?? "";

  return (
    <Panel
      title="Due and coming up"
      description="The next two weeks"
      className={props.className}
      action={
        <Link href="/recurring" className="text-sm text-primary underline">
          Recurring
        </Link>
      }
    >
      {upcoming.isError ? (
        <Notice tone="error">Could not load this. Check your connection.</Notice>
      ) : !upcoming.data ? (
        <Skeleton aria-label="Loading" className="h-20" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Repeat}
          message="Nothing due. Add your rent, salary and other repeating items under Recurring."
        />
      ) : (
        <>
          <ul aria-label="Due and coming up" className="-mx-4 divide-y divide-border sm:-mx-5">
            {items.slice(0, SHOWN).map((item) => (
              <DueItem
                key={`${item.ruleId}:${item.dueDate}`}
                item={item}
                today={upcoming.data.today}
                accountName={accountName}
                numberFormat={props.numberFormat}
              />
            ))}
          </ul>
          {items.length > SHOWN && (
            <Link href="/recurring" className="text-sm text-primary underline">
              {items.length - SHOWN} more
            </Link>
          )}
        </>
      )}
    </Panel>
  );
}
