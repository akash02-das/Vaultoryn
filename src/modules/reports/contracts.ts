import { z } from "zod";
import { defineContract } from "@/lib/api/contract";
import { CURRENCY_CODES } from "@/lib/money/currencies";
import { CATEGORY_COLORS, CATEGORY_ICONS } from "@/modules/categories/types";
import { periodQuerySchema } from "./validation";

export const overviewContract = defineContract({
  method: "get",
  path: "/api/v1/reports/overview",
  tag: "Reports",
  summary: "Income, spending and net worth for the dashboard",
  description:
    "In the base currency. Income and spending use each day's rate. Currencies with no known rate are left out and listed in `otherCurrencies`. Spending is net of refunds. `spending` covers the current month, with subcategories added to their parent.",
  query: z.strictObject({ months: z.coerce.number().int().min(1).max(12).default(6) }),
  response: z.object({
    currency: z.enum(CURRENCY_CODES),
    month: z.string(),
    months: z.array(
      z.object({
        month: z.string(),
        income: z.string(),
        expense: z.string(),
        savingsRate: z.number().int().nullable(),
      }),
    ),
    spending: z.array(
      z.object({
        categoryId: z.uuid(),
        name: z.string(),
        icon: z.enum(CATEGORY_ICONS),
        color: z.enum(CATEGORY_COLORS),
        amount: z.string(),
      }),
    ),
    netWorth: z.array(z.object({ date: z.iso.date(), amount: z.string() })),
    otherCurrencies: z.array(z.enum(CURRENCY_CODES)),
  }),
  errors: { 404: "`VAULT_NOT_FOUND`" },
});

const figures = {
  income: z.string(),
  expense: z.string(),
  saved: z.string().describe("Income minus spending"),
  savingsRate: z.number().int().nullable().describe("Per cent of income; null with no income"),
};

const breakdown = z.array(
  z.object({
    categoryId: z.uuid(),
    name: z.string(),
    icon: z.enum(CATEGORY_ICONS),
    color: z.enum(CATEGORY_COLORS),
    amount: z.string().describe("Includes its subcategories"),
    share: z.number().int().nullable(),
    subcategories: z.array(
      z.object({ categoryId: z.uuid(), name: z.string(), amount: z.string() }),
    ),
  }),
);

export const periodContract = defineContract({
  method: "get",
  path: "/api/v1/reports/period",
  tag: "Reports",
  summary: "A report for any date range",
  description:
    "Defaults to this month so far. `previous` is as many whole months before, the same days of the month before, or as many days before, to match the range. Every category amount matches `GET /api/v1/activity` with that `categoryId`, `from` and `to`. `timeline` is daily up to 31 days, monthly beyond.",
  query: periodQuerySchema,
  response: z.object({
    currency: z.enum(CURRENCY_CODES),
    from: z.iso.date(),
    to: z.iso.date(),
    totals: z.object(figures),
    previous: z.object({ from: z.iso.date(), to: z.iso.date(), ...figures }),
    income: breakdown,
    expense: breakdown,
    timeline: z.object({
      granularity: z.enum(["day", "month"]),
      points: z.array(z.object({ date: z.iso.date(), income: z.string(), expense: z.string() })),
    }),
    netWorth: z.array(z.object({ date: z.iso.date(), amount: z.string() })),
    otherCurrencies: z.array(z.enum(CURRENCY_CODES)),
  }),
  errors: { 404: "`VAULT_NOT_FOUND`" },
});

export const reportContracts = [overviewContract, periodContract];
