import type { AccountOption, CategoryOption } from "@/components/transactions/transaction-form";
import { listAccounts } from "@/modules/accounts/service";
import { listCategories } from "@/modules/categories/service";

/** The choices for the form. An archived one is offered only if it is already in use. */
export async function formOptions(
  userId: string,
  keep: { accountIds?: string[]; categoryId?: string | null } = {},
) {
  const [accounts, categories] = await Promise.all([
    listAccounts(userId, { includeArchived: true }),
    listCategories(userId, { includeArchived: true }),
  ]);
  const names = new Map(categories.map((c) => [c.id, c.name]));
  return {
    accounts: accounts
      .filter((a) => !a.archived || keep.accountIds?.includes(a.id))
      .map((a): AccountOption => ({ id: a.id, label: a.name, currency: a.currency })),
    categories: categories
      .filter((c) => !c.archived || c.id === keep.categoryId)
      .map((c): CategoryOption => ({
        id: c.id,
        kind: c.kind,
        label: c.parentId ? `${names.get(c.parentId)} › ${c.name}` : c.name,
      })),
  };
}
