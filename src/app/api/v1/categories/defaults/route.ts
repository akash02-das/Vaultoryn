import { handle } from "@/lib/api/handler";
import { addDefaultCategoriesContract } from "@/modules/categories/contracts";
import { addDefaultCategories } from "@/modules/categories/service";

export const POST = handle(addDefaultCategoriesContract, async ({ user }) => ({
  categories: await addDefaultCategories(user.id),
}));
