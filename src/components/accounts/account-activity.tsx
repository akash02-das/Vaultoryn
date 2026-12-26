"use client";

import { ArrowLeftRight } from "lucide-react";
import { TransactionList } from "@/components/transactions/transaction-list";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ListSkeleton, LoadError } from "@/components/ui/query-state";
import { useAccounts, useCategories, useTransactions } from "@/lib/api/hooks";
import type { NumberFormat } from "@/lib/money/format";

export function AccountActivity(props: { accountId: string; numberFormat: NumberFormat }) {
  const transactions = useTransactions({ limit: 10, accountId: props.accountId });
  const accounts = useAccounts();
  const categories = useCategories();
  const queries = [transactions, accounts, categories];

  if (queries.some((q) => q.isError)) {
    return <LoadError retry={() => queries.forEach((q) => void q.refetch())} />;
  }
  if (!transactions.data || !accounts.data || !categories.data) return <ListSkeleton rows={3} />;
  if (transactions.data.length === 0) {
    return (
      <Card>
        <EmptyState icon={ArrowLeftRight} message="Nothing recorded on this account yet." />
      </Card>
    );
  }
  return (
    <TransactionList
      transactions={transactions.data}
      accounts={accounts.data}
      categories={categories.data}
      numberFormat={props.numberFormat}
    />
  );
}
