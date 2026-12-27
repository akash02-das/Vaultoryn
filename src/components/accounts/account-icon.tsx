import {
  Banknote,
  CreditCard,
  HandCoins,
  Landmark,
  PiggyBank,
  Smartphone,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import type { AccountType } from "@/modules/accounts/types";

const ICONS: Record<AccountType, LucideIcon> = {
  cash: Banknote,
  bank: Landmark,
  mobile_wallet: Smartphone,
  credit_card: CreditCard,
  savings: PiggyBank,
  loan: HandCoins,
  investment: TrendingUp,
};

export function AccountIcon({ type }: { type: AccountType }) {
  const Icon = ICONS[type];
  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-primary">
      <Icon aria-hidden className="size-5" />
    </span>
  );
}
