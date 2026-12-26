import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import {
  DeleteTransaction,
  RestoreTransaction,
} from "@/components/transactions/transaction-actions";
import { TransferForm } from "@/components/transactions/transfer-form";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { PageHeader } from "@/components/ui/page-header";
import { todayIn } from "@/lib/dates";
import { DomainError } from "@/lib/errors";
import { formatDate } from "@/lib/format-date";
import { requireVault } from "@/lib/session";
import { getTransfer } from "@/modules/transactions/transfers";
import { formOptions } from "../../options";

export const metadata: Metadata = { title: "Transfer" };

export default async function TransferPage({ params }: { params: Promise<{ id: string }> }) {
  const { user, vault } = await requireVault();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const transfer = await getTransfer(user.id, id.data).catch((error: unknown) => {
    if (error instanceof DomainError && error.kind === "not_found") notFound();
    throw error;
  });
  const options = await formOptions(user.id, {
    accountIds: [transfer.fromAccountId, transfer.toAccountId],
    categoryId: transfer.feeCategoryId,
  });
  const name = (accountId: string) => options.accounts.find((a) => a.id === accountId)?.label;

  return (
    <div className="mx-auto max-w-md space-y-6">
      <PageHeader
        title={`${transfer.deleted ? "Deleted" : "Edit"} transfer`}
        back={{ href: "/transactions", label: "Back to transactions" }}
      />
      {transfer.deleted ? (
        <Card className="space-y-4">
          <p className="text-sm break-words">
            <Money
              value={transfer.amount}
              currency={transfer.currency}
              numberFormat={vault.numberFormat}
            />{" "}
            from {name(transfer.fromAccountId) ?? "an archived account"} to{" "}
            {name(transfer.toAccountId) ?? "an archived account"} on {formatDate(transfer.date)}. It
            does not count towards any balance.
          </p>
          <RestoreTransaction id={transfer.id} resource="transfers" />
        </Card>
      ) : (
        <>
          <Card>
            <TransferForm
              accounts={options.accounts}
              categories={options.categories.filter((c) => c.kind === "expense")}
              transferId={transfer.id}
              today={todayIn(vault.timezone)}
              defaults={{
                date: transfer.date,
                fromAccountId: transfer.fromAccountId,
                toAccountId: transfer.toAccountId,
                amount: transfer.amount,
                receivedAmount:
                  transfer.currency === transfer.receivedCurrency ? "" : transfer.receivedAmount,
                feeAmount: transfer.feeAmount ?? "",
                feeCategoryId: transfer.feeCategoryId ?? "",
                notes: transfer.notes ?? "",
              }}
            />
          </Card>
          <DeleteTransaction id={transfer.id} resource="transfers" />
        </>
      )}
    </div>
  );
}
