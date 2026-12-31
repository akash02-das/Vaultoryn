import type { CurrencyCode } from "@/lib/money/currencies";
import type { CategoryKind } from "@/modules/categories/types";

type Account = { id: string; name: string; currency: CurrencyCode; archived: boolean };
type Category = {
  id: string;
  parentId: string | null;
  name: string;
  kind: CategoryKind;
  archived: boolean;
};

export type Keep = { accountIds?: string[]; categoryId?: string | null };

/** The choices for a money form. An archived one is offered only if it is already in use. */
export function toFormOptions(accounts: Account[], categories: Category[], keep: Keep = {}) {
  const names = new Map(categories.map((c) => [c.id, c.name]));
  return {
    accounts: accounts
      .filter((a) => !a.archived || keep.accountIds?.includes(a.id))
      .map((a) => ({ id: a.id, label: a.name, currency: a.currency })),
    categories: categories
      .filter((c) => !c.archived || c.id === keep.categoryId)
      .map((c) => ({
        id: c.id,
        kind: c.kind,
        label: c.parentId ? `${names.get(c.parentId)} › ${c.name}` : c.name,
      })),
  };
}
