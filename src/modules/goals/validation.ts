import { z } from "zod";
import { CURRENCY_CODES } from "@/lib/money/currencies";

const amount = z.string().min(1, "Enter an amount").max(32);
const date = z.iso
  .date("Use the format YYYY-MM-DD")
  .refine((value) => value >= "1970-01-01" && value <= "2100-12-31", "Choose a nearer date");
const notes = z
  .string()
  .trim()
  .max(1000)
  .transform((value) => value || null)
  .nullable()
  .default(null);

/** The same shape creates a goal and replaces one. */
export const goalSchema = z.strictObject({
  name: z.string().trim().min(1, "Enter a name").max(100),
  targetAmount: amount.describe("Above zero, in `currency`"),
  currency: z.enum(CURRENCY_CODES),
  targetDate: date
    .nullable()
    .default(null)
    .describe("Without one there is no monthly figure, such as for an emergency fund"),
  accountId: z
    .uuid("Choose an account")
    .nullable()
    .default(null)
    .describe("Its balance is then what has been saved, and no contributions are recorded"),
  notes,
});

export const contributionSchema = z.strictObject({
  amount: amount.describe("In the goal's currency. Negative for money taken out."),
  date: date.optional().describe("Defaults to today"),
  notes,
  idempotencyKey: z
    .uuid()
    .optional()
    .describe("Send the same value when retrying, and it is recorded once."),
});

export const goalQuerySchema = z.strictObject({
  includeArchived: z.enum(["true", "false"]).default("false"),
});
