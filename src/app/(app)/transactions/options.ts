import { toFormOptions, type Keep } from "@/components/transactions/form-options";
import { listAccounts } from "@/modules/accounts/service";
import { listCategories } from "@/modules/categories/service";

export async function formOptions(userId: string, keep: Keep = {}) {
  const [accounts, categories] = await Promise.all([
    listAccounts(userId, { includeArchived: true }),
    listCategories(userId, { includeArchived: true }),
  ]);
  return toFormOptions(accounts, categories, keep);
}
