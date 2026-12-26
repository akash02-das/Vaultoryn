import { z } from "zod";
import { defineContract } from "@/lib/api/contract";
import { CATEGORY_COLORS, CATEGORY_ICONS, CATEGORY_KINDS } from "./types";
import { createCategorySchema, orderCategoriesSchema, updateCategorySchema } from "./validation";

const category = z.object({
  id: z.uuid(),
  parentId: z.uuid().nullable(),
  kind: z.enum(CATEGORY_KINDS),
  name: z.string(),
  icon: z.enum(CATEGORY_ICONS),
  color: z.enum(CATEGORY_COLORS),
  archived: z.boolean(),
});
const list = z.object({ categories: z.array(category) });

const tag = "Categories";
const params = z.object({ id: z.uuid() });
const noVault = { 404: "`VAULT_NOT_FOUND`" };
const notFound = { 404: "`CATEGORY_NOT_FOUND` or `VAULT_NOT_FOUND`" };
const nameTaken = "`CATEGORY_NAME_TAKEN`: a category beside it already has this name";

export const listCategoriesContract = defineContract({
  method: "get",
  path: "/api/v1/categories",
  tag,
  summary: "List categories, each parent followed by its subcategories",
  query: z.strictObject({
    kind: z.enum(CATEGORY_KINDS).optional(),
    includeArchived: z.enum(["true", "false"]).default("false"),
  }),
  response: list,
  errors: noVault,
});

export const createCategoryContract = defineContract({
  method: "post",
  path: "/api/v1/categories",
  tag,
  summary: "Add a category or subcategory",
  description: "Subcategories go one level deep.",
  body: createCategorySchema,
  response: category,
  status: 201,
  errors: { ...noVault, 409: nameTaken },
});

export const addDefaultCategoriesContract = defineContract({
  method: "post",
  path: "/api/v1/categories/defaults",
  tag,
  summary: "Add any default categories you are missing",
  description:
    "New vaults already have them. Nothing is duplicated, and your own categories are not changed.",
  response: list,
  errors: noVault,
});

export const orderCategoriesContract = defineContract({
  method: "put",
  path: "/api/v1/categories/order",
  tag,
  summary: "Reorder categories that sit side by side",
  body: orderCategoriesSchema,
  response: list,
  errors: noVault,
});

export const getCategoryContract = defineContract({
  method: "get",
  path: "/api/v1/categories/{id}",
  tag,
  summary: "Read one category",
  params,
  response: category,
  errors: notFound,
});

export const updateCategoryContract = defineContract({
  method: "patch",
  path: "/api/v1/categories/{id}",
  tag,
  summary: "Rename, restyle or move a category",
  description: "The kind cannot be changed. A category with subcategories cannot become one.",
  params,
  body: updateCategorySchema,
  response: category,
  errors: { ...notFound, 409: nameTaken },
});

export const deleteCategoryContract = defineContract({
  method: "delete",
  path: "/api/v1/categories/{id}",
  tag,
  summary: "Delete a category that was added by mistake",
  params,
  status: 204,
  description: "Also removes, for good, any deleted transactions that used it.",
  errors: {
    ...notFound,
    409: "`CATEGORY_HAS_SUBCATEGORIES`, or `CATEGORY_IN_USE`: archive it instead",
  },
});

export const archiveCategoryContract = defineContract({
  method: "post",
  path: "/api/v1/categories/{id}/archive",
  tag,
  summary: "Archive a category and its subcategories",
  params,
  response: category,
  errors: notFound,
});

export const restoreCategoryContract = defineContract({
  method: "post",
  path: "/api/v1/categories/{id}/restore",
  tag,
  summary: "Restore a category, with the subcategories archived along with it",
  params,
  response: category,
  errors: { ...notFound, 409: `${nameTaken}, or \`PARENT_ARCHIVED\`: restore the parent first` },
});

export const categoryContracts = [
  listCategoriesContract,
  createCategoryContract,
  addDefaultCategoriesContract,
  orderCategoriesContract,
  getCategoryContract,
  updateCategoryContract,
  deleteCategoryContract,
  archiveCategoryContract,
  restoreCategoryContract,
];
