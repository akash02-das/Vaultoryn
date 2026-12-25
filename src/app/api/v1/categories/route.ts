import { handle } from "@/lib/api/handler";
import { createCategoryContract, listCategoriesContract } from "@/modules/categories/contracts";
import { createCategory, listCategories } from "@/modules/categories/service";

export const GET = handle(listCategoriesContract, async ({ user, query }) => ({
  categories: await listCategories(user.id, {
    kind: query.kind,
    includeArchived: query.includeArchived === "true",
  }),
}));

export const POST = handle(createCategoryContract, ({ user, body }) =>
  createCategory(user.id, body),
);
