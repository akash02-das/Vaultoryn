import { handle } from "@/lib/api/handler";
import { restoreCategoryContract } from "@/modules/categories/contracts";
import { restoreCategory } from "@/modules/categories/service";

export const POST = handle(restoreCategoryContract, ({ user, params }) =>
  restoreCategory(user.id, params.id),
);
