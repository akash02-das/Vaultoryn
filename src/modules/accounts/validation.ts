import { z } from "zod";
import { ACCOUNT_TYPES } from "./types";
import { CURRENCY_CODES } from "@/lib/money/currencies";

const name = z.string().trim().min(1, "Give the account a name").max(60);
const type = z.enum(ACCOUNT_TYPES);
const amount = z
  .string()
  .max(32)
  .describe('Decimal amount as text, such as "125000.00". Negative means money you owe.');
const openingDate = z.iso
  .date("Use the format YYYY-MM-DD")
  .refine((value) => value >= "1970-01-01", "Date is too far in the past")
  .describe("YYYY-MM-DD, not later than today");

export const createAccountSchema = z.strictObject({
  name,
  type,
  currency: z.enum(CURRENCY_CODES).describe("Cannot be changed later"),
  openingBalance: amount.default("0"),
  openingDate: openingDate.optional().describe("YYYY-MM-DD. Defaults to today."),
  includeInNetWorth: z.boolean().default(true),
});

export const updateAccountSchema = z
  .strictObject({
    name: name.optional(),
    type: type.optional(),
    openingBalance: amount.optional(),
    openingDate: openingDate.optional(),
    includeInNetWorth: z.boolean().optional(),
  })
  .refine((value) => Object.values(value).some((v) => v !== undefined), "Nothing to change");
