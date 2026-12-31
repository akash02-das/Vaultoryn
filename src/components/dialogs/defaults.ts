/** What each form starts with. Shared by the pages and the dialogs. */
import type { AccountValues } from "@/components/accounts/account-form";
import type { GoalValues } from "@/components/goals/goal-form";
import type { RuleValues } from "@/components/recurring/rule-form";
import type { TransactionValues } from "@/components/transactions/transaction-form";
import type { TransferValues } from "@/components/transactions/transfer-form";
import type { Account, Transaction, Transfer } from "@/lib/api/hooks";
import type { CurrencyCode } from "@/lib/money/currencies";
import { negateAmount } from "@/lib/money/format";
import { isDebtType } from "@/modules/accounts/types";

export function accountDefaults(account: Account): AccountValues {
  const { openingBalance } = account;
  const isZero = /^-?0(\.0+)?$/.test(openingBalance);
  return {
    name: account.name,
    type: account.type,
    currency: account.currency,
    // A debt is shown as the amount owed.
    amount: isDebtType(account.type) && !isZero ? negateAmount(openingBalance) : openingBalance,
    openingDate: account.openingDate,
    includeInNetWorth: account.includeInNetWorth,
  };
}

export const newAccount = (currency: CurrencyCode, today: string): AccountValues => ({
  name: "",
  type: "",
  currency,
  amount: "",
  openingDate: today,
  includeInNetWorth: true,
});

export const newTransaction = (
  type: "expense" | "income",
  today: string,
  accountId: string,
): TransactionValues => ({
  type,
  date: today,
  accountId,
  categoryId: "",
  amount: "",
  refund: false,
  originalCurrency: "",
  originalAmount: "",
  payee: "",
  notes: "",
});

export const transactionDefaults = (saved: Transaction): TransactionValues => ({
  type: saved.type,
  date: saved.date,
  accountId: saved.accountId,
  categoryId: saved.categoryId,
  amount: saved.amount,
  refund: saved.refund,
  originalCurrency: saved.originalCurrency ?? "",
  originalAmount: saved.originalAmount ?? "",
  payee: saved.payee ?? "",
  notes: saved.notes ?? "",
});

export const newTransfer = (
  today: string,
  accountId: string,
  toAccountId: string,
): TransferValues => ({
  date: today,
  fromAccountId: toAccountId ? "" : accountId,
  toAccountId,
  amount: "",
  receivedAmount: "",
  feeAmount: "",
  feeCategoryId: "",
  notes: "",
});

export const transferDefaults = (saved: Transfer): TransferValues => ({
  date: saved.date,
  fromAccountId: saved.fromAccountId,
  toAccountId: saved.toAccountId,
  amount: saved.amount,
  receivedAmount: saved.currency === saved.receivedCurrency ? "" : saved.receivedAmount,
  feeAmount: saved.feeAmount ?? "",
  feeCategoryId: saved.feeCategoryId ?? "",
  notes: saved.notes ?? "",
});

export const newGoal = (currency: CurrencyCode): GoalValues => ({
  name: "",
  targetAmount: "",
  currency,
  targetDate: "",
  accountId: "",
  notes: "",
});

export const newRule = (today: string, accountId: string): RuleValues => ({
  name: "",
  type: "expense",
  accountId,
  toAccountId: "",
  categoryId: "",
  amount: "",
  receivedAmount: "",
  feeAmount: "",
  feeCategoryId: "",
  payee: "",
  notes: "",
  frequency: "monthly",
  interval: "1",
  startDate: today,
  endDate: "",
  autoPost: false,
});

/** Accounts a goal can follow: not debts, and not archived unless already linked. */
export const savingChoices = (
  accounts: Pick<Account, "id" | "name" | "type" | "currency" | "archived">[],
  keptId?: string | null,
) =>
  accounts
    .filter(
      (a) => a.id === keptId || (!a.archived && a.type !== "credit_card" && a.type !== "loan"),
    )
    .map((a) => ({ id: a.id, label: `${a.name} (${a.currency})` }));
