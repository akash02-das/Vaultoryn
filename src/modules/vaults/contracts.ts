import { z } from "zod";
import { defineContract } from "@/lib/api/contract";
import { CURRENCY_CODES } from "@/lib/money/currencies";
import { NUMBER_FORMATS } from "@/lib/money/format";
import { createVaultSchema, updatePreferencesSchema, updateVaultSchema } from "./validation";

const vault = z.object({
  id: z.uuid(),
  name: z.string(),
  baseCurrency: z.enum(CURRENCY_CODES),
  timezone: z.string(),
  monthStartDay: z.number().int(),
  role: z.enum(["owner", "editor", "viewer"]),
});
const preferences = z.object({ numberFormat: z.enum(NUMBER_FORMATS) });
const noVault = { 404: "`VAULT_NOT_FOUND`: no vault has been created yet" };

export const getMe = defineContract({
  method: "get",
  path: "/api/v1/me",
  tag: "Me",
  summary: "The signed-in user",
  response: z.object({ id: z.string(), name: z.string(), email: z.email(), hasVault: z.boolean() }),
});

export const getVaultContract = defineContract({
  method: "get",
  path: "/api/v1/vault",
  tag: "Vault",
  summary: "Read your vault",
  response: vault,
  errors: noVault,
});

export const createVaultContract = defineContract({
  method: "post",
  path: "/api/v1/vault",
  tag: "Vault",
  summary: "Create your vault",
  description:
    "Each user has one vault. The base currency is BDT unless you choose another. It starts with default categories, which you can change or delete.",
  body: createVaultSchema.strict(),
  response: vault,
  status: 201,
  errors: { 409: "`VAULT_EXISTS`: you already have a vault" },
});

export const updateVaultContract = defineContract({
  method: "patch",
  path: "/api/v1/vault",
  tag: "Vault",
  summary: "Change vault name, base currency, timezone or month start day",
  body: updateVaultSchema,
  response: vault,
  errors: noVault,
});

export const getPreferencesContract = defineContract({
  method: "get",
  path: "/api/v1/preferences",
  tag: "Preferences",
  summary: "Read your display preferences",
  response: preferences,
});

export const updatePreferencesContract = defineContract({
  method: "patch",
  path: "/api/v1/preferences",
  tag: "Preferences",
  summary: "Change your number format",
  body: updatePreferencesSchema,
  response: preferences,
});

export const listCurrencies = defineContract({
  method: "get",
  path: "/api/v1/currencies",
  tag: "Reference",
  summary: "Supported currencies",
  response: z.object({
    currencies: z.array(
      z.object({
        code: z.enum(CURRENCY_CODES),
        name: z.string(),
        symbol: z.string(),
        decimals: z.number().int(),
      }),
    ),
  }),
});

export const vaultContracts = [
  getMe,
  getVaultContract,
  createVaultContract,
  updateVaultContract,
  getPreferencesContract,
  updatePreferencesContract,
  listCurrencies,
];
