import { z } from "zod";
import { defineContract } from "@/lib/api/contract";
import { CURRENCY_CODES } from "@/lib/money/currencies";
import { createTransactionSchema, TRANSACTION_TYPES, updateTransactionSchema } from "./validation";

export const transaction = z.object({
  id: z.uuid(),
  type: z.enum(TRANSACTION_TYPES),
  date: z.iso.date(),
  accountId: z.uuid(),
  categoryId: z.uuid(),
  amount: z.string(),
  currency: z.enum(CURRENCY_CODES),
  refund: z.boolean(),
  originalAmount: z.string().nullable(),
  originalCurrency: z.enum(CURRENCY_CODES).nullable(),
  payee: z.string().nullable(),
  notes: z.string().nullable(),
  deleted: z.boolean(),
  createdAt: z.iso.datetime().describe("When it was recorded; orders items on the same date"),
});

const tag = "Transactions";
const params = z.object({ id: z.uuid() });
const notFound = { 404: "`TRANSACTION_NOT_FOUND` or `VAULT_NOT_FOUND`" };

export const listTransactionsContract = defineContract({
  method: "get",
  path: "/api/v1/transactions",
  tag,
  summary: "Recent income and expenses, newest first",
  description: "Search, filters and paging come later in Phase 3.",
  query: z.strictObject({
    limit: z.coerce.number().int().min(1).max(200).default(50),
    accountId: z.uuid().optional(),
    deleted: z.enum(["true", "false"]).default("false").describe("Show deleted ones instead"),
  }),
  response: z.object({ transactions: z.array(transaction) }),
  errors: { 404: "`VAULT_NOT_FOUND`" },
});

export const createTransactionContract = defineContract({
  method: "post",
  path: "/api/v1/transactions",
  tag,
  summary: "Record income or an expense",
  body: createTransactionSchema,
  response: transaction,
  status: 201,
  errors: {
    404: "`VAULT_NOT_FOUND`",
    409: "`IDEMPOTENCY_KEY_REUSED`: this key already recorded something else",
  },
});

export const getTransactionContract = defineContract({
  method: "get",
  path: "/api/v1/transactions/{id}",
  tag,
  summary: "Read one transaction",
  params,
  response: transaction,
  errors: notFound,
});

export const updateTransactionContract = defineContract({
  method: "patch",
  path: "/api/v1/transactions/{id}",
  tag,
  summary: "Correct a transaction",
  description: "The type cannot be changed. Moving to another currency needs a new amount.",
  params,
  body: updateTransactionSchema,
  response: transaction,
  errors: notFound,
});

export const deleteTransactionContract = defineContract({
  method: "delete",
  path: "/api/v1/transactions/{id}",
  tag,
  summary: "Delete a transaction",
  description: "It stops counting and can be restored.",
  params,
  status: 204,
  errors: notFound,
});

export const restoreTransactionContract = defineContract({
  method: "post",
  path: "/api/v1/transactions/{id}/restore",
  tag,
  summary: "Restore a deleted transaction",
  params,
  response: transaction,
  errors: notFound,
});

export const transactionContracts = [
  listTransactionsContract,
  createTransactionContract,
  getTransactionContract,
  updateTransactionContract,
  deleteTransactionContract,
  restoreTransactionContract,
];
