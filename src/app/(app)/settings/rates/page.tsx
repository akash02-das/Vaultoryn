import type { Metadata } from "next";
import { RatesView } from "@/components/rates/rates-view";
import { todayIn } from "@/lib/dates";
import { isCurrencyCode, type CurrencyCode } from "@/lib/money/currencies";
import { requireVault } from "@/lib/session";

export const metadata: Metadata = { title: "Currencies and rates" };

export default async function RatesPage({
  searchParams,
}: {
  searchParams: Promise<{ currency?: string }>;
}) {
  const { vault } = await requireVault();
  const { currency = "" } = await searchParams;
  return (
    <RatesView
      base={vault.baseCurrency as CurrencyCode}
      today={todayIn(vault.timezone)}
      currency={isCurrencyCode(currency) ? currency : undefined}
    />
  );
}
