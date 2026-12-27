import { z } from "zod";
import { CATEGORY_COLORS, CATEGORY_ICONS, CATEGORY_KINDS } from "./types";

const name = z.string().trim().min(1, "Give the category a name").max(40);
const icon = z.enum(CATEGORY_ICONS);
const color = z.enum(CATEGORY_COLORS);
const kind = z.enum(CATEGORY_KINDS);
const parentId = z.uuid().nullable().describe("null for a top-level category");

export const createCategorySchema = z.strictObject({
  name,
  kind: kind.describe("Cannot be changed later"),
  parentId: parentId.default(null),
  icon: icon.default("tag"),
  color: color.default("gray"),
});

export const updateCategorySchema = z
  .strictObject({
    name: name.optional(),
    parentId: parentId.optional(),
    icon: icon.optional(),
    color: color.optional(),
  })
  .refine((value) => Object.values(value).some((v) => v !== undefined), "Nothing to change");

export const orderCategoriesSchema = z.strictObject({
  kind,
  parentId,
  ids: z
    .array(z.uuid())
    .min(1)
    .max(200)
    .describe("Every active category with this kind and parent, in the order you want"),
});
