import type { Metadata } from "next";
import Link from "next/link";
import { TransactionForm } from "@/components/transactions/transaction-form";
import { Card } from "@/components/ui/card";
import { todayIn } from "@/lib/dates";
import { requireVault } from "@/lib/session";
import { formOptions } from "../options";

export const metadata: Metadata = { title: "Add transaction" };

export default async function NewTransactionPage({
  searchParams,
}: {
  searchParams: Promise<{ account?: string }>;
}) {
  const { user, vault } = await requireVault();
  const today = todayIn(vault.timezone);
  const options = await formOptions(user.id);
  const { account } = await searchParams;
  const chosen =
    options.accounts.find((a) => a.id === account) ??
    (options.accounts.length === 1 ? options.accounts[0] : undefined);

  return (
    <div className="mx-auto max-w-md space-y-6">
      <h1 className="font-display text-2xl font-semibold">Add transaction</h1>
      <Card>
        {options.accounts.length === 0 ? (
          <p className="text-sm text-muted">
            <Link href="/accounts/new" className="text-primary underline">
              Add an account
            </Link>{" "}
            first, so there is somewhere for the money to come from.
          </p>
        ) : (
          <TransactionForm
            {...options}
            today={today}
            defaults={{
              type: "expense",
              date: today,
              accountId: chosen?.id ?? "",
              categoryId: "",
              amount: "",
              refund: false,
              originalCurrency: "",
              originalAmount: "",
              payee: "",
              notes: "",
            }}
          />
        )}
      </Card>
    </div>
  );
}
