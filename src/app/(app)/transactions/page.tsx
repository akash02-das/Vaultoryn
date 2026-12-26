import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { RestoreTransaction } from "@/components/transactions/transaction-actions";
import { TransactionList } from "@/components/transactions/transaction-list";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { requireVault } from "@/lib/session";
import { listAccounts } from "@/modules/accounts/service";
import { listCategories } from "@/modules/categories/service";
import { listTransactions } from "@/modules/transactions/service";

export const metadata: Metadata = { title: "Transactions" };

const LIMIT = 50;

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<{ deleted?: string; removed?: string }>;
}) {
  const { user, vault } = await requireVault();
  const query = await searchParams;
  const deleted = query.deleted === "true";
  const removed = z.uuid().safeParse(query.removed);
  const [transactions, trash, accounts, categories] = await Promise.all([
    listTransactions(user.id, { deleted, limit: LIMIT }),
    listTransactions(user.id, { deleted: true, limit: 1 }),
    listAccounts(user.id, { includeArchived: true }),
    listCategories(user.id, { includeArchived: true }),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-2xl font-semibold">
          {deleted ? "Deleted transactions" : "Transactions"}
        </h1>
        {!deleted && (
          <Link href="/transactions/new" className={buttonClass()}>
            <Plus aria-hidden className="size-4" />
            Add transaction
          </Link>
        )}
      </div>

      {removed.success && trash.length > 0 && (
        <Card className="flex flex-wrap items-center justify-between gap-3 p-4!">
          <p role="status" className="text-sm">
            Transaction deleted.
          </p>
          <RestoreTransaction id={removed.data} label="Undo" />
        </Card>
      )}

      {transactions.length === 0 && (
        <Card>
          <p className="text-sm text-muted">
            {deleted
              ? "Nothing has been deleted."
              : "No transactions yet. Record what you spend and earn, and your balances follow."}
          </p>
        </Card>
      )}

      <TransactionList
        transactions={transactions}
        accounts={accounts}
        categories={categories}
        numberFormat={vault.numberFormat}
      />

      {transactions.length === LIMIT && (
        <p className="text-sm text-muted">
          Showing the latest {LIMIT}. Search and older entries are coming next.
        </p>
      )}

      {(deleted || trash.length > 0) && (
        <Link
          href={deleted ? "/transactions" : "/transactions?deleted=true"}
          className="inline-block text-sm text-primary underline"
        >
          {deleted ? "Back to transactions" : "Show deleted"}
        </Link>
      )}
    </div>
  );
}
