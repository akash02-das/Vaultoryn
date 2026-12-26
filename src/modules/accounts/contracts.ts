import { z } from "zod";
import { defineContract } from "@/lib/api/contract";
import { CURRENCY_CODES } from "@/lib/money/currencies";
import { ACCOUNT_TYPES } from "./types";
import { createAccountSchema, updateAccountSchema } from "./validation";

const money = z.string().describe("Decimal amount as text");

const account = z.object({
  id: z.uuid(),
  name: z.string(),
  type: z.enum(ACCOUNT_TYPES),
  currency: z.enum(CURRENCY_CODES),
  balance: money,
  openingBalance: money,
  openingDate: z.iso.date(),
  includeInNetWorth: z.boolean(),
  archived: z.boolean(),
});

const params = z.object({ id: z.uuid() });
const notFound = { 404: "`ACCOUNT_NOT_FOUND` or `VAULT_NOT_FOUND`" };
const nameTaken = "`ACCOUNT_NAME_TAKEN`: another active account has this name";
const tag = "Accounts";

export const listAccountsContract = defineContract({
  method: "get",
  path: "/api/v1/accounts",
  tag,
  summary: "List accounts with their balances",
  query: z.strictObject({ includeArchived: z.enum(["true", "false"]).default("false") }),
  response: z.object({ accounts: z.array(account) }),
  errors: { 404: "`VAULT_NOT_FOUND`" },
});

export const createAccountContract = defineContract({
  method: "post",
  path: "/api/v1/accounts",
  tag,
  summary: "Add an account and its opening balance",
  body: createAccountSchema,
  response: account,
  status: 201,
  errors: { 404: "`VAULT_NOT_FOUND`", 409: nameTaken },
});

export const accountSummaryContract = defineContract({
  method: "get",
  path: "/api/v1/accounts/summary",
  tag,
  summary: "Net worth in your base currency",
  description:
    "Counts active accounts marked for net worth, converting other currencies at today's rate. `converted` shows each rate used. Money with no known rate is left out, listed in `otherCurrencies`, and `complete` is false.",
  response: z.object({
    baseCurrency: z.enum(CURRENCY_CODES),
    netWorth: money,
    assets: money,
    liabilities: money,
    complete: z.boolean(),
    converted: z.array(
      z.object({
        accountId: z.uuid(),
        currency: z.enum(CURRENCY_CODES),
        balance: money,
        balanceInBase: money,
        rate: z.string(),
        rateDate: z.iso.date(),
        source: z.string(),
        stale: z.boolean(),
      }),
    ),
    otherCurrencies: z.array(z.object({ currency: z.enum(CURRENCY_CODES), balance: money })),
  }),
  errors: { 404: "`VAULT_NOT_FOUND`" },
});

export const getAccountContract = defineContract({
  method: "get",
  path: "/api/v1/accounts/{id}",
  tag,
  summary: "Read one account",
  params,
  response: account,
  errors: notFound,
});

export const updateAccountContract = defineContract({
  method: "patch",
  path: "/api/v1/accounts/{id}",
  tag,
  summary: "Change an account or correct its opening balance",
  description: "The currency cannot be changed.",
  params,
  body: updateAccountSchema,
  response: account,
  errors: { ...notFound, 409: nameTaken },
});

export const deleteAccountContract = defineContract({
  method: "delete",
  path: "/api/v1/accounts/{id}",
  tag,
  summary: "Delete an account that was added by mistake",
  description:
    "Only possible while the account has nothing but its opening balance. Deleted transactions on it are removed for good.",
  params,
  status: 204,
  errors: { ...notFound, 409: "`ACCOUNT_IN_USE`: archive it instead" },
});

export const archiveAccountContract = defineContract({
  method: "post",
  path: "/api/v1/accounts/{id}/archive",
  tag,
  summary: "Archive an account",
  description: "Hides it and leaves it out of net worth. Its history is kept.",
  params,
  response: account,
  errors: notFound,
});

export const restoreAccountContract = defineContract({
  method: "post",
  path: "/api/v1/accounts/{id}/restore",
  tag,
  summary: "Restore an archived account",
  params,
  response: account,
  errors: { ...notFound, 409: nameTaken },
});

export const accountContracts = [
  listAccountsContract,
  createAccountContract,
  accountSummaryContract,
  getAccountContract,
  updateAccountContract,
  deleteAccountContract,
  archiveAccountContract,
  restoreAccountContract,
];
