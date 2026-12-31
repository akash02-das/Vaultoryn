"use client";

import { createContext, useContext } from "react";
import { todayIn } from "@/lib/dates";
import type { CurrencyCode } from "@/lib/money/currencies";
import type { NumberFormat } from "@/lib/money/format";

type Vault = { baseCurrency: CurrencyCode; numberFormat: NumberFormat; timezone: string };

const VaultContext = createContext<Vault | null>(null);

export function VaultProvider({ children, ...vault }: Vault & { children: React.ReactNode }) {
  return <VaultContext.Provider value={vault}>{children}</VaultContext.Provider>;
}

/** The vault's settings, for dialogs, which have no server page to pass them down. */
export function useVault() {
  const vault = useContext(VaultContext)!;
  return { ...vault, today: todayIn(vault.timezone) };
}
