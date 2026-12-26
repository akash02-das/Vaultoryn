import type { Metadata } from "next";
import Link from "next/link";
import { ArchiveActions } from "@/components/ui/archive-actions";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { ACCOUNT_TYPE_LABELS } from "@/modules/accounts/types";
import { loadAccount } from "./load";

export const metadata: Metadata = { title: "Account" };

export default async function AccountPage({ params }: { params: Promise<{ id: string }> }) {
  const { account, vault } = await loadAccount(params);
  const money = (value: string) => (
    <Money value={value} currency={account.currency} numberFormat={vault.numberFormat} />
  );
  const rows = [
    ["Type", ACCOUNT_TYPE_LABELS[account.type]],
    ["Currency", account.currency],
    ["Opening balance", money(account.openingBalance)],
    ["As of", account.openingDate],
    ["In net worth", account.includeInNetWorth && !account.archived ? "Yes" : "No"],
  ] as const;

  return (
    <div className="space-y-6">
      <Link href="/accounts" className="text-sm text-primary underline">
        Back to accounts
      </Link>
      <div className="flex items-start justify-between gap-4">
        <h1 className="min-w-0 font-display text-2xl font-semibold break-words">{account.name}</h1>
        <Link href={`/accounts/${account.id}/edit`} className={buttonClass("secondary")}>
          Edit
        </Link>
      </div>
      {account.archived && <p className="text-sm text-warning">This account is archived.</p>}
      <Card>
        <p className="text-sm text-muted">Balance</p>
        <p className="mt-1 font-display text-3xl font-semibold">{money(account.balance)}</p>
        {!account.archived && (
          <Link
            href={`/transactions/new?account=${account.id}`}
            className={buttonClass("primary", "mt-4")}
          >
            Add transaction
          </Link>
        )}
      </Card>
      <Card>
        <dl className="space-y-3 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4">
              <dt className="text-muted">{label}</dt>
              <dd className="min-w-0 text-right">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <ArchiveActions
        path={`/api/v1/accounts/${account.id}`}
        listHref="/accounts"
        noun="account"
        archived={account.archived}
        archiveMessage="It is hidden and left out of net worth. Its history is kept and you can restore it."
        deleteMessage="This cannot be undone. Only accounts with no transactions can be deleted."
      />
    </div>
  );
}
