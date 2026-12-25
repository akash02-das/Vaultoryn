import { z } from "zod";
import { CURRENCY_CODES, DEFAULT_CURRENCY } from "@/lib/money/currencies";
import { NUMBER_FORMATS } from "@/lib/money/format";

export const createVaultSchema = z.object({
  name: z.string().trim().min(1, "Give your vault a name").max(60),
  baseCurrency: z.enum(CURRENCY_CODES).default(DEFAULT_CURRENCY),
  numberFormat: z.enum(NUMBER_FORMATS).default("south_asian"),
});

export type CreateVaultInput = z.input<typeof createVaultSchema>;
