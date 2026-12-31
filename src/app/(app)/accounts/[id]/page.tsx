import { AccountForm } from "@/components/accounts/account-form";
import { accountDefaults } from "@/components/dialogs/defaults";
import { todayIn } from "@/lib/dates";
import { AddTransaction } from "@/components/dialogs/content";
import { DialogLink } from "@/components/ui/form-dialog";
import { ArrowLeftRight, Pencil, Plus } from "lucide-react";
import type { Metadata } from "next";
import { AccountActivity } from "@/components/accounts/account-activity";
import { ConvertedBalance } from "@/components/rates/converted-balance";
import { ArchiveActions } from "@/components/ui/archive-actions";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { PageHeader } from "@/components/ui/page-header";
import { formatDate } from "@/lib/format-date";
import { ACCOUNT_TYPE_LABELS, isDebtType } from "@/modules/accounts/types";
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
    ["As of", formatDate(account.openingDate)],
    ["In net worth", account.includeInNetWorth && !account.archived ? "Yes" : "No"],
  ] as const;

  return (
    <div className="space-y-6">
      <PageHeader title={account.name} back={{ href: "/accounts", label: "Back to accounts" }}>
        <DialogLink
          href={`/accounts/${account.id}/edit`}
          dialog={{
            title: "Edit account",
            content: (
              <AccountForm
                accountId={account.id}
                today={todayIn(vault.timezone)}
                defaults={accountDefaults(account)}
              />
            ),
          }}
          className={buttonClass("secondary")}
        >
          <Pencil aria-hidden />
          Edit
        </DialogLink>
      </PageHeader>
      {account.archived && <p className="text-sm text-warning">This account is archived.</p>}
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-6">
          <Card>
            <p className="text-sm text-muted-foreground">Balance</p>
            <p className="mt-1 font-display text-3xl font-semibold sm:text-4xl">
              {money(account.balance)}
            </p>
            <ConvertedBalance accountId={account.id} numberFormat={vault.numberFormat} withRate />
            {!account.archived && (
              <div className="mt-4 flex flex-wrap gap-2">
                <DialogLink
                  href={`/transactions/new?account=${account.id}`}
                  dialog={{
                    title: "Add transaction",
                    content: <AddTransaction accountId={account.id} />,
                  }}
                  className={buttonClass()}
                >
                  <Plus aria-hidden />
                  Add transaction
                </DialogLink>
                <DialogLink
                  dialog={{
                    title: "Add transaction",
                    content: (
                      <AddTransaction
                        type="transfer"
                        {...{
                          [isDebtType(account.type) ? "toAccountId" : "accountId"]: account.id,
                        }}
                      />
                    ),
                  }}
                  href={`/transactions/new?type=transfer&${isDebtType(account.type) ? "to" : "account"}=${account.id}`}
                  className={buttonClass("secondary")}
                >
                  <ArrowLeftRight aria-hidden />
                  {account.type === "credit_card"
                    ? "Pay this card"
                    : account.type === "loan"
                      ? "Repay loan"
                      : "Transfer"}
                </DialogLink>
              </div>
            )}
          </Card>
          <AccountActivity accountId={account.id} numberFormat={vault.numberFormat} />
        </div>
        <div className="space-y-4">
          <Card>
            <dl className="space-y-3 text-sm">
              {rows.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">{label}</dt>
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
      </div>
    </div>
  );
}
