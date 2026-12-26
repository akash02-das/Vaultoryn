import { z } from "zod";
import { defineContract } from "@/lib/api/contract";
import { transaction } from "./contracts";
import { transfer } from "./transfer-contracts";
import { activityQuerySchema, bulkCategorySchema } from "./validation";

export const listActivityContract = defineContract({
  method: "get",
  path: "/api/v1/activity",
  tag: "Activity",
  summary: "Search income, expenses and transfers",
  description:
    "Filters combine. `total` counts every match, across pages. Comparing or sorting amounts needs `currency`.",
  query: activityQuerySchema,
  response: z.object({
    items: z.array(z.union([transaction, transfer.extend({ type: z.literal("transfer") })])),
    page: z.number().int(),
    pageSize: z.number().int(),
    total: z.number().int(),
  }),
  errors: { 404: "`VAULT_NOT_FOUND`" },
});

export const bulkCategoryContract = defineContract({
  method: "post",
  path: "/api/v1/transactions/bulk-category",
  tag: "Transactions",
  summary: "Change the category of several transactions",
  description: "All must be expenses, or all income. Nothing changes if any one cannot.",
  body: bulkCategorySchema,
  response: z.object({ updated: z.number().int() }),
  errors: { 404: "`TRANSACTION_NOT_FOUND` or `VAULT_NOT_FOUND`" },
});

export const suggestPayeesContract = defineContract({
  method: "get",
  path: "/api/v1/payees",
  tag: "Activity",
  summary: "Payees used before, with the category and account used last",
  description: "For quick entry. A category or account archived since comes back as null.",
  query: z.strictObject({
    type: z.enum(["expense", "income"]).default("expense"),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
  response: z.object({
    payees: z.array(
      z.object({
        payee: z.string(),
        categoryId: z.uuid().nullable(),
        accountId: z.uuid().nullable(),
      }),
    ),
  }),
  errors: { 404: "`VAULT_NOT_FOUND`" },
});

export const activityContracts = [
  listActivityContract,
  bulkCategoryContract,
  suggestPayeesContract,
];
