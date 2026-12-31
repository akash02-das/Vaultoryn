import type { Metadata } from "next";
import { GoalsView } from "@/components/goals/goals-view";
import { requireVault } from "@/lib/session";

export const metadata: Metadata = { title: "Savings goals" };

export default async function GoalsPage() {
  const { vault } = await requireVault();
  return <GoalsView numberFormat={vault.numberFormat} />;
}
