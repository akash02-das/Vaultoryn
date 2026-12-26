import type { Metadata } from "next";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import { requireVault } from "@/lib/session";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const { vault } = await requireVault();
  return <DashboardView numberFormat={vault.numberFormat} />;
}
