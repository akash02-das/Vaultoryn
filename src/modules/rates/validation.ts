import { z } from "zod";
import { CURRENCY_CODES } from "@/lib/money/currencies";

const date = z.iso
  .date("Use the format YYYY-MM-DD")
  .refine((value) => value >= "1970-01-01", "Date is too far in the past");

export const setRateSchema = z.strictObject({
  currency: z.enum(CURRENCY_CODES).describe("The foreign currency"),
  rate: z
    .string()
    .regex(/^\d{1,9}(\.\d{1,10})?$/, "Enter a plain number, such as 122.5")
    .refine((value) => /[1-9]/.test(value), "Enter a rate above zero")
    .describe("What one unit costs in your base currency"),
  date: date.optional().describe("Applies from this day on. Defaults to today."),
});
