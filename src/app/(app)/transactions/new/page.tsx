import type { Metadata } from "next";
import Link from "next/link";
import { NewTransaction } from "@/components/transactions/new-transaction";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { todayIn } from "@/lib/dates";
import { requireVault } from "@/lib/session";
import { formOptions } from "../options";

export const metadata: Metadata = { title: "Add transaction" };

export default async function NewTransactionPage({
  searchParams,
}: {
  searchParams: Promise<{ account?: string; to?: string; type?: string }>;
}) {
  const { user, vault } = await requireVault();
  const options = await formOptions(user.id);
  const query = await searchParams;
  const known = (id?: string) => options.accounts.find((a) => a.id === id)?.id;
  const chosen =
    known(query.account) ?? (options.accounts.length === 1 ? options.accounts[0]!.id : "");

  return (
    <div className="mx-auto max-w-md space-y-6">
      <PageHeader
        title="Add transaction"
        back={{ href: "/transactions", label: "Back to transactions" }}
      />
      <Card>
        {options.accounts.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            <Link href="/accounts/new" className="text-primary underline">
              Add an account
            </Link>{" "}
            first, so there is somewhere for the money to come from.
          </p>
        ) : (
          <NewTransaction
            {...options}
            today={todayIn(vault.timezone)}
            initialType={
              query.type === "transfer" || query.type === "income" ? query.type : "expense"
            }
            accountId={chosen}
            toAccountId={known(query.to) ?? ""}
          />
        )}
      </Card>
    </div>
  );
}
