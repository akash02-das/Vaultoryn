import { z } from "zod";
import { defineContract } from "@/lib/api/contract";
import { CURRENCY_CODES } from "@/lib/money/currencies";
import { CATEGORY_COLORS, CATEGORY_ICONS } from "@/modules/categories/types";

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
    months: z.array(z.object({ month: z.string(), income: z.string(), expense: z.string() })),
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

export const reportContracts = [overviewContract];
