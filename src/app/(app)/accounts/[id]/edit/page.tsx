import { PageHeader } from "@/components/ui/page-header";
import type { Metadata } from "next";
import { AccountForm } from "@/components/accounts/account-form";
import { Card } from "@/components/ui/card";
import { todayIn } from "@/lib/dates";
import { accountDefaults } from "@/components/dialogs/defaults";
import { loadAccount } from "../load";

export const metadata: Metadata = { title: "Edit account" };

export default async function EditAccountPage({ params }: { params: Promise<{ id: string }> }) {
  const { account, vault } = await loadAccount(params);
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
          defaults={accountDefaults(account)}
        />
      </Card>
    </div>
  );
}
