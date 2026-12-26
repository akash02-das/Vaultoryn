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
