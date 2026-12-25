import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { requireVault } from "@/lib/session";
import { listAccounts } from "@/modules/accounts/service";
import { ACCOUNT_TYPE_LABELS, ACCOUNT_TYPES } from "@/modules/accounts/types";

export const metadata: Metadata = { title: "Accounts" };

export default async function AccountsPage({
  searchParams,
}: {
  searchParams: Promise<{ archived?: string }>;
}) {
  const { user, vault } = await requireVault();
  const showArchived = (await searchParams).archived === "true";
  const accounts = await listAccounts(user.id, { includeArchived: true });
  const hidden = accounts.filter((a) => a.archived).length;
  const shown = accounts.filter((a) => showArchived || !a.archived);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-display text-2xl font-semibold">Accounts</h1>
        <Link href="/accounts/new" className={buttonClass()}>
          <Plus aria-hidden className="size-4" />
          Add account
        </Link>
      </div>

      {shown.length === 0 && (
        <Card>
          <p className="text-sm text-muted">
            {accounts.length === 0
              ? "No accounts yet. Add your bank account, wallet or cash, with what is in it today."
              : "All your accounts are archived."}
          </p>
        </Card>
      )}

      {ACCOUNT_TYPES.map((type) => {
        const group = shown.filter((a) => a.type === type);
        if (group.length === 0) return null;
        return (
          <section key={type} aria-labelledby={`group-${type}`} className="space-y-2">
            <h2 id={`group-${type}`} className="text-sm font-medium text-muted">
              {ACCOUNT_TYPE_LABELS[type]}
            </h2>
            <Card className="p-0!">
              <ul className="divide-y divide-border">
                {group.map((account) => (
                  <li key={account.id}>
                    <Link
                      href={`/accounts/${account.id}`}
                      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 hover:bg-background"
                    >
                      <span className="min-w-0 break-words">
                        {account.name}
                        {account.archived && (
                          <span className="ml-2 text-xs text-muted">Archived</span>
                        )}
                      </span>
                      <Money
                        value={account.balance}
                        currency={account.currency}
                        numberFormat={vault.numberFormat}
                        className="font-medium"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          </section>
        );
      })}

      {hidden > 0 && (
        <Link
          href={showArchived ? "/accounts" : "/accounts?archived=true"}
          className="inline-block text-sm text-primary underline"
        >
          {showArchived ? "Hide archived" : `Show archived (${hidden})`}
        </Link>
      )}
    </div>
  );
}
