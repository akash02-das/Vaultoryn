import type { Metadata } from "next";
import { TransactionsView } from "@/components/transactions/transactions-view";
import { requireVault } from "@/lib/session";

export const metadata: Metadata = { title: "Transactions" };

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<{ deleted?: string }>;
}) {
  const { vault } = await requireVault();
  const deleted = (await searchParams).deleted === "true";
  return <TransactionsView deleted={deleted} numberFormat={vault.numberFormat} />;
}
