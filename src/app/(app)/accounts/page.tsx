import type { Metadata } from "next";
import { AccountsView } from "@/components/accounts/accounts-view";
import { requireVault } from "@/lib/session";

export const metadata: Metadata = { title: "Accounts" };

export default async function AccountsPage({
  searchParams,
}: {
  searchParams: Promise<{ archived?: string }>;
}) {
  const { vault } = await requireVault();
  const showArchived = (await searchParams).archived === "true";
  return <AccountsView showArchived={showArchived} numberFormat={vault.numberFormat} />;
}
