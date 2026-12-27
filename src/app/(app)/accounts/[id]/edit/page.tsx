import { PageHeader } from "@/components/ui/page-header";
import type { Metadata } from "next";
import { AccountForm } from "@/components/accounts/account-form";
import { Card } from "@/components/ui/card";
import { todayIn } from "@/lib/dates";
import { negateAmount } from "@/lib/money/format";
import { isDebtType } from "@/modules/accounts/types";
import { loadAccount } from "../load";

export const metadata: Metadata = { title: "Edit account" };

export default async function EditAccountPage({ params }: { params: Promise<{ id: string }> }) {
  const { account, vault } = await loadAccount(params);
  const { openingBalance } = account;
  const isZero = /^-?0(\.0+)?$/.test(openingBalance);
  const amount =
    isDebtType(account.type) && !isZero ? negateAmount(openingBalance) : openingBalance;

  return (
    <div className="mx-auto max-w-md space-y-6">
      <PageHeader
        title="Edit account"
        back={{ href: `/accounts/${account.id}`, label: "Back to account" }}
      />
      <Card>
        <AccountForm
          accountId={account.id}
          today={todayIn(vault.timezone)}
          defaults={{
            name: account.name,
            type: account.type,
            currency: account.currency,
            amount,
            openingDate: account.openingDate,
            includeInNetWorth: account.includeInNetWorth,
          }}
        />
      </Card>
    </div>
  );
}
