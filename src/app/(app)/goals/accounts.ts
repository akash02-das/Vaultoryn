import { listAccounts } from "@/modules/accounts/service";

/** Accounts a goal can follow: not debts, and not archived unless already linked. */
export async function savingAccounts(userId: string, keptId?: string | null) {
  const accounts = await listAccounts(userId, { includeArchived: true });
  return accounts
    .filter(
      (a) => a.id === keptId || (!a.archived && a.type !== "credit_card" && a.type !== "loan"),
    )
    .map((a) => ({ id: a.id, label: `${a.name} (${a.currency})` }));
}
