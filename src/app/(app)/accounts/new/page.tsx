import type { Metadata } from "next";
import { AccountForm } from "@/components/accounts/account-form";
import { Card } from "@/components/ui/card";
import { todayIn } from "@/lib/dates";
import { isCurrencyCode } from "@/lib/money/currencies";
import { requireVault } from "@/lib/session";

export const metadata: Metadata = { title: "Add account" };

export default async function NewAccountPage() {
  const { vault } = await requireVault();
  const today = todayIn(vault.timezone);
  return (
    <div className="mx-auto max-w-md space-y-6">
      <h1 className="font-display text-2xl font-semibold">Add account</h1>
      <Card>
        <AccountForm
          today={today}
          defaults={{
            name: "",
            type: "",
            currency: isCurrencyCode(vault.baseCurrency) ? vault.baseCurrency : "BDT",
            amount: "",
            openingDate: today,
            includeInNetWorth: true,
          }}
        />
      </Card>
    </div>
  );
}
