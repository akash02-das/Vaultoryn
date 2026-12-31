import type { Metadata } from "next";
import { RecurringView } from "@/components/recurring/recurring-view";
import { requireVault } from "@/lib/session";

export const metadata: Metadata = { title: "Recurring" };

export default async function RecurringPage() {
  const { vault } = await requireVault();
  return <RecurringView numberFormat={vault.numberFormat} />;
}
