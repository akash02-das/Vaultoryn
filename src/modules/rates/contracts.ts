import { z } from "zod";
import { defineContract } from "@/lib/api/contract";
import { CURRENCY_CODES } from "@/lib/money/currencies";
import { setRateSchema } from "./validation";

const currency = z.enum(CURRENCY_CODES);
const ownRate = z.object({
  id: z.uuid(),
  currency,
  baseCurrency: currency,
  rate: z.string(),
  date: z.iso.date(),
});

const tag = "Exchange rates";
const noVault = { 404: "`VAULT_NOT_FOUND`" };

export const listRatesContract = defineContract({
  method: "get",
  path: "/api/v1/rates",
  tag,
  summary: "Rates into your base currency",
  description:
    "`rate` is what one unit costs in the base currency. `rateDate` is when it was published or set; `stale` marks a published rate more than four days old. A null rate means none is known.",
  query: z.strictObject({ date: z.iso.date().optional().describe("Defaults to today") }),
  response: z.object({
    baseCurrency: currency,
    date: z.iso.date(),
    rates: z.array(
      z.object({
        currency,
        rate: z.string().nullable(),
        rateDate: z.iso.date().nullable(),
        source: z.string().nullable(),
        stale: z.boolean(),
      }),
    ),
  }),
  errors: noVault,
});

export const refreshRatesContract = defineContract({
  method: "post",
  path: "/api/v1/rates/refresh",
  tag,
  summary: "Download the latest rates now",
  description:
    "Rates are also downloaded automatically when needed. `updated` is 0 if nothing is in another currency, or no source answered.",
  response: z.object({ updated: z.number().int() }),
  errors: noVault,
});

export const listOwnRatesContract = defineContract({
  method: "get",
  path: "/api/v1/rates/own",
  tag,
  summary: "Rates you have set yourself",
  response: z.object({ rates: z.array(ownRate) }),
  errors: noVault,
});

export const setOwnRateContract = defineContract({
  method: "put",
  path: "/api/v1/rates/own",
  tag,
  summary: "Set your own rate",
  description:
    "Used instead of the published rate from its date until a later one of yours, or until removed.",
  body: setRateSchema,
  response: ownRate,
  errors: noVault,
});

export const removeOwnRateContract = defineContract({
  method: "delete",
  path: "/api/v1/rates/own/{id}",
  tag,
  summary: "Remove your own rate",
  params: z.object({ id: z.uuid() }),
  status: 204,
  errors: { 404: "`RATE_NOT_FOUND` or `VAULT_NOT_FOUND`" },
});

export const rateContracts = [
  listRatesContract,
  refreshRatesContract,
  listOwnRatesContract,
  setOwnRateContract,
  removeOwnRateContract,
];
