import { z } from "zod";
import { defineContract } from "@/lib/api/contract";
import { CURRENCY_CODES } from "@/lib/money/currencies";
import { CATEGORY_COLORS, CATEGORY_ICONS } from "@/modules/categories/types";
import { copyBudgetsSchema, monthSchema, setBudgetSchema } from "./validation";

const currency = z.enum(CURRENCY_CODES);
const money = z.string().describe("Decimal string in the base currency");
const nullableMoney = money.nullable();

const saved = z.object({
  id: z.uuid(),
  categoryId: z.uuid(),
  month: z.string(),
  amount: z.string(),
  currency,
  rollover: z.boolean(),
});

const tag = "Budgets";
const noVault = { 404: "`VAULT_NOT_FOUND`" };

export const listBudgetsContract = defineContract({
  method: "get",
  path: "/api/v1/budgets",
  tag,
  summary: "A month's budgets, with spending against them",
  description:
    "Spending includes subcategories, refunds reduce it, and each day converts at its own rate. `limit` is the budget in the base currency, `carried` what rolled over, `remaining` = limit + carried − spent. `status` is `near` from 80% and `over` above 100%. Totals count a subcategory budget once, inside its parent's.",
  query: z.strictObject({ month: monthSchema.optional() }),
  response: z.object({
    month: z.string(),
    period: z.object({
      from: z.iso.date(),
      to: z.iso.date(),
      state: z.enum(["past", "current", "upcoming"]),
      days: z.number().int(),
      daysLeft: z.number().int().describe("Including today"),
    }),
    currency,
    totals: z.object({
      limit: money,
      carried: money,
      spent: money,
      remaining: money,
      unbudgetedSpent: money.describe("Spent in categories with no budget"),
    }),
    missingCurrencies: z.array(currency).describe("No rate known, so left out of the figures"),
    budgets: z.array(
      z.object({
        id: z.uuid(),
        categoryId: z.uuid(),
        parentId: z.uuid().nullable(),
        name: z.string(),
        icon: z.enum(CATEGORY_ICONS),
        color: z.enum(CATEGORY_COLORS),
        position: z.number().int(),
        archived: z.boolean(),
        amount: z.string().describe("As entered, in `currency`"),
        currency,
        rollover: z.boolean(),
        limit: nullableMoney,
        carried: money,
        spent: money,
        remaining: nullableMoney,
        percent: z.number().int().nullable(),
        status: z.enum(["ok", "near", "over"]).nullable(),
      }),
    ),
  }),
  errors: noVault,
});

export const setBudgetContract = defineContract({
  method: "put",
  path: "/api/v1/budgets",
  tag,
  summary: "Set a category's monthly limit",
  body: setBudgetSchema,
  response: saved,
  errors: noVault,
});

export const removeBudgetContract = defineContract({
  method: "delete",
  path: "/api/v1/budgets/{id}",
  tag,
  summary: "Remove a budget",
  params: z.object({ id: z.uuid() }),
  status: 204,
  errors: { 404: "`BUDGET_NOT_FOUND` or `VAULT_NOT_FOUND`" },
});

export const copyBudgetsContract = defineContract({
  method: "post",
  path: "/api/v1/budgets/copy",
  tag,
  summary: "Copy last month's budgets",
  description:
    "Adds the previous month's budgets that this month does not have yet. Archived categories are skipped.",
  body: copyBudgetsSchema,
  response: z.object({ month: z.string(), copied: z.number().int() }),
  errors: noVault,
});

export const budgetContracts = [
  listBudgetsContract,
  setBudgetContract,
  removeBudgetContract,
  copyBudgetsContract,
];
