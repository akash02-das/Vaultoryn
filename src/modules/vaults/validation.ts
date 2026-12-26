import { z } from "zod";
import { CURRENCY_CODES, DEFAULT_CURRENCY } from "@/lib/money/currencies";
import { NUMBER_FORMATS } from "@/lib/money/format";

const name = z.string().trim().min(1, "Give your vault a name").max(60);
const baseCurrency = z.enum(CURRENCY_CODES);
const numberFormat = z.enum(NUMBER_FORMATS);

function isTimezone(value: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const createVaultSchema = z.object({
  name,
  baseCurrency: baseCurrency.default(DEFAULT_CURRENCY),
  numberFormat: numberFormat.default("south_asian"),
});

export const updateVaultSchema = z
  .strictObject({
    name: name.optional(),
    baseCurrency: baseCurrency.optional(),
    timezone: z.string().max(64).refine(isTimezone, "Unknown timezone").optional(),
    monthStartDay: z
      .int()
      .min(1)
      .max(28)
      .optional()
      .describe("The day your budget month starts, such as your salary day"),
  })
  .refine((value) => Object.values(value).some((v) => v !== undefined), "Nothing to change");

export const updatePreferencesSchema = z.strictObject({ numberFormat });

export type CreateVaultInput = z.input<typeof createVaultSchema>;
