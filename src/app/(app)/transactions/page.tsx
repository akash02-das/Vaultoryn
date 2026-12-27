import type { Metadata } from "next";
import { TransactionsView } from "@/components/transactions/transactions-view";
import { todayIn } from "@/lib/dates";
import { requireVault } from "@/lib/session";

export const metadata: Metadata = { title: "Transactions" };

export default async function TransactionsPage() {
  const { vault } = await requireVault();
  return <TransactionsView numberFormat={vault.numberFormat} today={todayIn(vault.timezone)} />;
}
