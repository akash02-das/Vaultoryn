import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import {
  RestoreTransaction,
  DeleteTransaction,
} from "@/components/transactions/transaction-actions";
import { TransactionForm } from "@/components/transactions/transaction-form";
import { formatDate } from "@/components/transactions/transaction-list";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { todayIn } from "@/lib/dates";
import { DomainError } from "@/lib/errors";
import { requireVault } from "@/lib/session";
import { getTransaction } from "@/modules/transactions/service";
import { formOptions } from "../options";

export const metadata: Metadata = { title: "Transaction" };

export default async function TransactionPage({ params }: { params: Promise<{ id: string }> }) {
  const { user, vault } = await requireVault();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const transaction = await getTransaction(user.id, id.data).catch((error: unknown) => {
    if (error instanceof DomainError && error.kind === "not_found") notFound();
    throw error;
  });

  return (
    <div className="mx-auto max-w-md space-y-6">
      <Link href="/transactions" className="text-sm text-primary underline">
        Back to transactions
      </Link>
      <h1 className="font-display text-2xl font-semibold">
        {transaction.deleted ? "Deleted" : "Edit"} {transaction.type}
      </h1>
      {transaction.deleted ? (
        <Card className="space-y-4">
          <p className="text-sm break-words">
            <Money
              value={transaction.amount}
              currency={transaction.currency}
              numberFormat={vault.numberFormat}
            />{" "}
            on {formatDate(transaction.date)}
            {transaction.payee && `, ${transaction.payee}`}. It does not count towards any balance.
          </p>
          <RestoreTransaction id={transaction.id} label="Restore" />
        </Card>
      ) : (
        <>
          <Card>
            <TransactionForm
              {...await formOptions(user.id, transaction)}
              transactionId={transaction.id}
              today={todayIn(vault.timezone)}
              defaults={{
                type: transaction.type,
                date: transaction.date,
                accountId: transaction.accountId,
                categoryId: transaction.categoryId,
                amount: transaction.amount,
                refund: transaction.refund,
                originalCurrency: transaction.originalCurrency ?? "",
                originalAmount: transaction.originalAmount ?? "",
                payee: transaction.payee ?? "",
                notes: transaction.notes ?? "",
              }}
            />
          </Card>
          <DeleteTransaction id={transaction.id} />
        </>
      )}
    </div>
  );
}
