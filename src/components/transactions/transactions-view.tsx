"use client";

import { ArrowLeftRight, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { TransactionList } from "@/components/transactions/transaction-list";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { ListSkeleton, LoadError } from "@/components/ui/query-state";
import { useAccounts, useCategories, useTransactions } from "@/lib/api/hooks";
import type { NumberFormat } from "@/lib/money/format";

const LIMIT = 50;

export function TransactionsView(props: { deleted: boolean; numberFormat: NumberFormat }) {
  const { deleted } = props;
  const transactions = useTransactions({ limit: LIMIT, deleted });
  const trash = useTransactions({ limit: 1, deleted: true });
  const accounts = useAccounts();
  const categories = useCategories();
  const queries = [transactions, accounts, categories];
  const add = (
    <Link href="/transactions/new" className={buttonClass()}>
      <Plus aria-hidden />
      Add transaction
    </Link>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={deleted ? "Deleted transactions" : "Transactions"}
        description={
          deleted ? "Restore anything removed by mistake." : "Your latest income and spending."
        }
        back={deleted ? { href: "/transactions", label: "Back to transactions" } : undefined}
      >
        {!deleted && add}
      </PageHeader>

      {queries.some((q) => q.isError) ? (
        <LoadError retry={() => queries.forEach((q) => void q.refetch())} />
      ) : !transactions.data || !accounts.data || !categories.data ? (
        <ListSkeleton />
      ) : transactions.data.length === 0 ? (
        <Card>
          <EmptyState
            icon={deleted ? Trash2 : ArrowLeftRight}
            message={
              deleted
                ? "Nothing has been deleted."
                : "No transactions yet. Record what you spend and earn, and your balances follow."
            }
          />
        </Card>
      ) : (
        <TransactionList
          transactions={transactions.data}
          accounts={accounts.data}
          categories={categories.data}
          numberFormat={props.numberFormat}
        />
      )}

      {transactions.data?.length === LIMIT && (
        <p className="text-sm text-muted-foreground">
          Showing the latest {LIMIT}. Search and older entries are coming next.
        </p>
      )}

      {!deleted && !!trash.data?.length && (
        <Link
          href="/transactions?deleted=true"
          className="inline-block text-sm text-primary underline"
        >
          Show deleted
        </Link>
      )}
    </div>
  );
}
