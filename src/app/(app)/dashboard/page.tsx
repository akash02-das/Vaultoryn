import { CircleCheck, CircleDashed } from "lucide-react";
import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { formatMoney } from "@/lib/money/format";
import { isCurrencyCode } from "@/lib/money/currencies";
import { requireVault } from "@/lib/session";

export const metadata: Metadata = { title: "Dashboard" };

const steps = [
  { label: "Create your vault", done: true },
  { label: "Add your accounts and opening balances", done: false },
  { label: "Record your first transaction", done: false },
  { label: "Set a monthly budget", done: false },
];

export default async function DashboardPage() {
  const { vault } = await requireVault();
  const currency = isCurrencyCode(vault.baseCurrency) ? vault.baseCurrency : "BDT";

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-semibold">Dashboard</h1>
      <Card>
        <p className="text-sm text-muted">Net worth</p>
        <p className="mt-1 font-display text-3xl font-semibold tabular-nums">
          {formatMoney(0n, currency, { numberFormat: vault.numberFormat })}
        </p>
      </Card>
      <Card>
        <h2 className="mb-3 font-display text-lg font-semibold">Getting started</h2>
        <ul className="space-y-3">
          {steps.map((step) => (
            <li key={step.label} className="flex items-center gap-3 text-sm">
              {step.done ? (
                <CircleCheck aria-label="Done" className="size-5 text-income" />
              ) : (
                <CircleDashed aria-label="Not done yet" className="size-5 text-muted" />
              )}
              {step.label}
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-muted">
          Accounts and transactions arrive in the next phase.
        </p>
      </Card>
    </div>
  );
}
