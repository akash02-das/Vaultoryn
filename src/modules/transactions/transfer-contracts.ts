import { z } from "zod";
import { defineContract } from "@/lib/api/contract";
import { CURRENCY_CODES } from "@/lib/money/currencies";
import { createTransferSchema, updateTransferSchema } from "./validation";

export const transfer = z.object({
  id: z.uuid(),
  date: z.iso.date(),
  fromAccountId: z.uuid(),
  toAccountId: z.uuid(),
  amount: z.string(),
  currency: z.enum(CURRENCY_CODES),
  receivedAmount: z.string(),
  receivedCurrency: z.enum(CURRENCY_CODES),
  feeAmount: z.string().nullable(),
  feeCategoryId: z.uuid().nullable(),
  notes: z.string().nullable(),
  deleted: z.boolean(),
  createdAt: z.iso.datetime().describe("When it was recorded; orders items on the same date"),
});

const tag = "Transfers";
const params = z.object({ id: z.uuid() });
const notFound = { 404: "`TRANSFER_NOT_FOUND` or `VAULT_NOT_FOUND`" };

export const listTransfersContract = defineContract({
  method: "get",
  path: "/api/v1/transfers",
  tag,
  summary: "Recent transfers, newest first",
  query: z.strictObject({
    limit: z.coerce.number().int().min(1).max(200).default(50),
    accountId: z.uuid().optional().describe("Money in or out of this account"),
    deleted: z.enum(["true", "false"]).default("false").describe("Show deleted ones instead"),
  }),
  response: z.object({ transfers: z.array(transfer) }),
  errors: { 404: "`VAULT_NOT_FOUND`" },
});

export const createTransferContract = defineContract({
  method: "post",
  path: "/api/v1/transfers",
  tag,
  summary: "Move money between your accounts",
  description:
    "Includes paying a credit card or loan. Not counted as income or expense; a fee is an expense.",
  body: createTransferSchema,
  response: transfer,
  status: 201,
  errors: {
    404: "`VAULT_NOT_FOUND`",
    409: "`IDEMPOTENCY_KEY_REUSED`: this key already recorded something else",
  },
});

export const getTransferContract = defineContract({
  method: "get",
  path: "/api/v1/transfers/{id}",
  tag,
  summary: "Read one transfer",
  params,
  response: transfer,
  errors: notFound,
});

export const updateTransferContract = defineContract({
  method: "patch",
  path: "/api/v1/transfers/{id}",
  tag,
  summary: "Correct a transfer",
  description:
    "Changing to an account in another currency needs the amounts in that currency. Send `feeAmount: null` to remove a fee.",
  params,
  body: updateTransferSchema,
  response: transfer,
  errors: notFound,
});

export const deleteTransferContract = defineContract({
  method: "delete",
  path: "/api/v1/transfers/{id}",
  tag,
  summary: "Delete a transfer",
  description: "Both accounts and any fee stop counting it. It can be restored.",
  params,
  status: 204,
  errors: notFound,
});

export const restoreTransferContract = defineContract({
  method: "post",
  path: "/api/v1/transfers/{id}/restore",
  tag,
  summary: "Restore a deleted transfer",
  params,
  response: transfer,
  errors: notFound,
});

export const transferContracts = [
  listTransfersContract,
  createTransferContract,
  getTransferContract,
  updateTransferContract,
  deleteTransferContract,
  restoreTransferContract,
];
