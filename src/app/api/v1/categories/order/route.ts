import { handle } from "@/lib/api/handler";
import { orderCategoriesContract } from "@/modules/categories/contracts";
import { orderCategories } from "@/modules/categories/service";

export const PUT = handle(orderCategoriesContract, async ({ user, body }) => ({
  categories: await orderCategories(user.id, body),
}));
