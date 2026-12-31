import { z } from "zod";
import { FREQUENCIES } from "./schedule";

export const RULE_TYPES = ["expense", "income", "transfer"] as const;
export const OCCURRENCE_STATUSES = ["pending", "posted", "skipped"] as const;
/** How far ahead the upcoming list looks, and how early something can be confirmed or skipped. */
export const MAX_AHEAD_DAYS = 92;

const amount = z.string().min(1, "Enter an amount").max(32);
const date = z.iso
  .date("Use the format YYYY-MM-DD")
  .refine((value) => value >= "1970-01-01", "Date is too far in the past");
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => value || null)
    .nullable()
    .default(null);

/** The same shape creates a rule and replaces one. */
export const ruleSchema = z.strictObject({
  name: z.string().trim().min(1, "Enter a name").max(100),
  type: z.enum(RULE_TYPES),
  accountId: z
    .uuid("Choose an account")
    .describe("Where the money leaves, or arrives for income. For transfers, the sending one."),
  toAccountId: z.uuid("Choose an account").nullable().default(null).describe("Transfers only"),
  categoryId: z
    .uuid("Choose a category")
    .nullable()
    .default(null)
    .describe("Required for expense and income"),
  amount: amount.describe("Always positive, in the account's currency"),
  receivedAmount: amount
    .nullable()
    .default(null)
    .describe("Transfers between currencies: what usually arrives"),
  feeAmount: amount.nullable().default(null).describe("Transfers only. Send with feeCategoryId."),
  feeCategoryId: z.uuid("Choose a category").nullable().default(null),
  payee: text(100),
  notes: text(1000),
  frequency: z.enum(FREQUENCIES),
  interval: z.number().int().min(1).max(100).default(1).describe("2 with weekly is fortnightly"),
  startDate: date.describe("The first due date. Later ones are counted from it."),
  endDate: date.nullable().default(null),
  autoPost: z
    .boolean()
    .default(false)
    .describe("Record it on the due date without asking. Otherwise it waits to be confirmed."),
});

export const occurrenceSchema = z.strictObject({ dueDate: date });

export const confirmSchema = z.strictObject({
  dueDate: date,
  date: date
    .optional()
    .describe("When it happened. Defaults to the due date, or today if earlier."),
  amount: amount.optional().describe("If it differs this time, such as a utility bill"),
  receivedAmount: amount.optional().describe("Transfers only"),
  feeAmount: amount.optional().describe("Transfers with a fee only"),
});

export const upcomingQuerySchema = z.strictObject({
  days: z.coerce.number().int().min(1).max(MAX_AHEAD_DAYS).default(30),
});
