"use client";

import { AddAccount } from "@/components/dialogs/content";
import { DialogLink } from "@/components/ui/form-dialog";
import { Landmark, Plus } from "lucide-react";
import Link from "next/link";
import { AccountIcon } from "@/components/accounts/account-icon";
import { ConvertedBalance } from "@/components/rates/converted-balance";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Money } from "@/components/ui/money";
import { PageHeader } from "@/components/ui/page-header";
import { ListSkeleton, LoadError } from "@/components/ui/query-state";
import { useAccounts } from "@/lib/api/hooks";
import type { NumberFormat } from "@/lib/money/format";
import { ACCOUNT_TYPE_LABELS, ACCOUNT_TYPES } from "@/modules/accounts/types";

export function AccountsView(props: { showArchived: boolean; numberFormat: NumberFormat }) {
  const { data: accounts, isError, refetch } = useAccounts();
  const hidden = accounts?.filter((a) => a.archived).length ?? 0;
  const shown = accounts?.filter((a) => props.showArchived || !a.archived) ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title="Accounts" description="Everywhere your money is, and what you owe.">
        <DialogLink
          href="/accounts/new"
          dialog={{ title: "Add account", content: <AddAccount /> }}
          className={buttonClass()}
        >
          <Plus aria-hidden />
          Add account
        </DialogLink>
      </PageHeader>

      {isError ? (
        <LoadError retry={() => void refetch()} />
      ) : !accounts ? (
        <ListSkeleton />
      ) : (
        shown.length === 0 && (
          <Card>
            <EmptyState
              icon={Landmark}
              message={
                accounts.length === 0
                  ? "No accounts yet. Add your bank account, wallet or cash, with what is in it today."
                  : "All your accounts are archived."
              }
            />
          </Card>
        )
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {ACCOUNT_TYPES.map((type) => {
          const group = shown.filter((a) => a.type === type);
          if (group.length === 0) return null;
          return (
            <section key={type} aria-labelledby={`group-${type}`} className="min-w-0 space-y-2">
              <h2 id={`group-${type}`} className="px-1 text-sm font-medium text-muted-foreground">
                {ACCOUNT_TYPE_LABELS[type]}
              </h2>
              <Card className="overflow-hidden p-0 sm:p-0">
                <ul className="divide-y divide-border">
                  {group.map((account) => (
                    <li key={account.id}>
                      <Link
                        href={`/accounts/${account.id}`}
                        className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/60 sm:px-5"
                      >
                        <AccountIcon type={account.type} />
                        <span className="min-w-0 flex-1 text-sm font-medium break-words">
                          {account.name}
                          {account.archived && (
                            <span className="ml-2 text-xs font-normal text-muted-foreground">
                              Archived
                            </span>
                          )}
                        </span>
                        <span className="flex max-w-[55%] flex-col items-end text-right">
                          <Money
                            value={account.balance}
                            currency={account.currency}
                            numberFormat={props.numberFormat}
                            className="font-semibold"
                          />
                          <ConvertedBalance
                            accountId={account.id}
                            numberFormat={props.numberFormat}
                          />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          );
        })}
      </div>

      {hidden > 0 && (
        <Link
          href={props.showArchived ? "/accounts" : "/accounts?archived=true"}
          className="inline-block text-sm text-primary underline"
        >
          {props.showArchived ? "Hide archived" : `Show archived (${hidden})`}
        </Link>
      )}
    </div>
  );
}
