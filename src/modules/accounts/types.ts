export const ACCOUNT_TYPES = [
  "cash",
  "bank",
  "mobile_wallet",
  "credit_card",
  "savings",
  "loan",
  "investment",
] as const;

export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  cash: "Cash",
  bank: "Bank account",
  mobile_wallet: "Mobile wallet",
  credit_card: "Credit card",
  savings: "Savings",
  loan: "Loan",
  investment: "Investment",
};

/** Types whose balance is normally money you owe, so forms ask for the amount owed. */
export const isDebtType = (type: string) => type === "credit_card" || type === "loan";
