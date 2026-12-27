import { z } from "zod";
import { CURRENCY_CODES } from "@/lib/money/currencies";

export const TRANSACTION_TYPES = ["income", "expense"] as const;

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
    .nullable();

const fields = {
  date,
  accountId: z.uuid("Choose an account"),
  categoryId: z.uuid("Choose a category"),
  amount: amount.describe('Always positive, such as "450.50". The type sets the direction.'),
  refund: z.boolean().describe("Money coming back from an earlier expense"),
  originalAmount: amount
    .nullable()
    .describe("What was charged, if in another currency. Send with originalCurrency."),
  originalCurrency: z.enum(CURRENCY_CODES).nullable(),
  payee: text(100),
  notes: text(1000),
};

export const createTransactionSchema = z.strictObject({
  type: z.enum(TRANSACTION_TYPES),
  ...fields,
  date: date.optional().describe("YYYY-MM-DD. Defaults to today."),
  refund: fields.refund.default(false),
  originalAmount: fields.originalAmount.default(null),
  originalCurrency: fields.originalCurrency.default(null),
  payee: fields.payee.default(null),
  notes: fields.notes.default(null),
  idempotencyKey: z
    .uuid()
    .optional()
    .describe("Send the same value when retrying, and it is recorded once."),
});

export const updateTransactionSchema = z
  .strictObject({
    date: fields.date.optional(),
    accountId: fields.accountId.optional(),
    categoryId: fields.categoryId.optional(),
    amount: fields.amount.optional(),
    refund: fields.refund.optional(),
    originalAmount: fields.originalAmount.optional(),
    originalCurrency: fields.originalCurrency.optional(),
    payee: fields.payee.optional(),
    notes: fields.notes.optional(),
  })
  .refine((value) => Object.values(value).some((v) => v !== undefined), "Nothing to change");

const transferFields = {
  date,
  fromAccountId: z.uuid("Choose an account"),
  toAccountId: z.uuid("Choose an account"),
  amount: amount.describe("What leaves the first account, not counting the fee"),
  receivedAmount: amount
    .nullable()
    .describe("What arrives. Needed only when the accounts use different currencies."),
  feeAmount: amount
    .nullable()
    .describe("Charged to the first account on top of the amount. Send with feeCategoryId."),
  feeCategoryId: z.uuid("Choose a category").nullable(),
  notes: text(1000),
};

export const createTransferSchema = z.strictObject({
  ...transferFields,
  date: date.optional().describe("YYYY-MM-DD. Defaults to today."),
  receivedAmount: transferFields.receivedAmount.default(null),
  feeAmount: transferFields.feeAmount.default(null),
  feeCategoryId: transferFields.feeCategoryId.default(null),
  notes: transferFields.notes.default(null),
  idempotencyKey: z
    .uuid()
    .optional()
    .describe("Send the same value when retrying, and it is recorded once."),
});

export const updateTransferSchema = z
  .strictObject({
    date: transferFields.date.optional(),
    fromAccountId: transferFields.fromAccountId.optional(),
    toAccountId: transferFields.toAccountId.optional(),
    amount: transferFields.amount.optional(),
    receivedAmount: transferFields.receivedAmount.optional(),
    feeAmount: transferFields.feeAmount.optional(),
    feeCategoryId: transferFields.feeCategoryId.optional(),
    notes: transferFields.notes.optional(),
  })
  .refine((value) => Object.values(value).some((v) => v !== undefined), "Nothing to change");

export const ACTIVITY_TYPES = ["expense", "income", "transfer"] as const;

/** Query strings arrive as text, so numbers are converted here. */
export const activityQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  q: z
    .string()
    .trim()
    .max(100)
    .optional()
    .describe("Looks in payee, notes, category names and account names"),
  type: z.enum(ACTIVITY_TYPES).optional(),
  accountId: z.uuid().optional().describe("Money in or out of this account"),
  categoryId: z.uuid().optional().describe("Includes its subcategories and transfer fees"),
  from: date.optional().describe("Earliest date, YYYY-MM-DD"),
  to: date.optional().describe("Latest date, YYYY-MM-DD"),
  currency: z
    .enum(CURRENCY_CODES)
    .optional()
    .describe("Currency that left or entered the account. For transfers, the sending one."),
  minAmount: amount.optional().describe("Needs currency"),
  maxAmount: amount.optional().describe("Needs currency"),
  sort: z.enum(["date", "amount"]).default("date").describe("amount needs currency"),
  order: z.enum(["asc", "desc"]).default("desc"),
  deleted: z.enum(["true", "false"]).default("false").describe("Show deleted ones instead"),
});

export const bulkCategorySchema = z.strictObject({
  ids: z.array(z.uuid()).min(1, "Choose at least one").max(100),
  categoryId: z.uuid("Choose a category"),
});
