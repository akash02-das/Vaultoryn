import type { Metadata } from "next";
import { BudgetsView } from "@/components/budgets/budgets-view";
import { requireVault } from "@/lib/session";
import { monthSchema } from "@/modules/budgets/validation";

export const metadata: Metadata = { title: "Budgets" };

export default async function BudgetsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const { vault } = await requireVault();
  const month = monthSchema.safeParse((await searchParams).month);
  return (
    <BudgetsView
      month={month.success ? month.data : undefined}
      startDay={vault.monthStartDay}
      numberFormat={vault.numberFormat}
    />
  );
}
