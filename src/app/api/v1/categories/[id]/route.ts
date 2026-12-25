import { handle } from "@/lib/api/handler";
import {
  deleteCategoryContract,
  getCategoryContract,
  updateCategoryContract,
} from "@/modules/categories/contracts";
import { deleteCategory, getCategory, updateCategory } from "@/modules/categories/service";

export const GET = handle(getCategoryContract, ({ user, params }) =>
  getCategory(user.id, params.id),
);

export const PATCH = handle(updateCategoryContract, ({ user, params, body }) =>
  updateCategory(user.id, params.id, body),
);

export const DELETE = handle(deleteCategoryContract, ({ user, params }) =>
  deleteCategory(user.id, params.id),
);
