import { z } from "zod";

export const monthSchema = z
  .string()
  .regex(/^20\d{2}-(0[1-9]|1[0-2])$/, "Use the format YYYY-MM")
  .describe("A budget month, named after the calendar month it starts in");

export const setBudgetSchema = z.strictObject({
  categoryId: z.uuid().describe("An expense category. Its subcategories are included."),
  month: monthSchema.optional().describe("Defaults to the current budget month"),
  amount: z.string().max(32).describe("The limit, in your base currency"),
  rollover: z
    .boolean()
    .optional()
    .describe("Add what was left of the previous month's budget. Kept as it was if omitted."),
});

export const copyBudgetsSchema = z.strictObject({
  month: monthSchema.optional().describe("The month to fill. Defaults to the current one."),
});
