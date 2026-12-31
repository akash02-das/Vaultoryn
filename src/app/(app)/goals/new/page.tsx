import type { Metadata } from "next";
import { GoalForm } from "@/components/goals/goal-form";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { todayIn } from "@/lib/dates";
import type { CurrencyCode } from "@/lib/money/currencies";
import { requireVault } from "@/lib/session";
import { savingAccounts } from "../accounts";

export const metadata: Metadata = { title: "Add goal" };

export default async function NewGoalPage() {
  const { user, vault } = await requireVault();
  return (
    <div className="mx-auto max-w-md space-y-6">
      <PageHeader title="Add goal" back={{ href: "/goals", label: "Back to goals" }} />
      <Card>
        <GoalForm
          accounts={await savingAccounts(user.id)}
          today={todayIn(vault.timezone)}
          defaults={{
            name: "",
            targetAmount: "",
            currency: vault.baseCurrency as CurrencyCode,
            targetDate: "",
            accountId: "",
            notes: "",
          }}
        />
      </Card>
    </div>
  );
}
