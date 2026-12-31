import { z } from "zod";
import { defineContract } from "@/lib/api/contract";
import { CURRENCY_CODES } from "@/lib/money/currencies";
import { FREQUENCIES } from "./schedule";
import {
  confirmSchema,
  OCCURRENCE_STATUSES,
  occurrenceSchema,
  RULE_TYPES,
  ruleSchema,
  upcomingQuerySchema,
} from "./validation";

const currency = z.enum(CURRENCY_CODES);

const template = {
  name: z.string(),
  type: z.enum(RULE_TYPES),
  accountId: z.uuid(),
  toAccountId: z.uuid().nullable(),
  categoryId: z.uuid().nullable(),
  amount: z.string().describe("In `currency`"),
  currency,
  receivedAmount: z.string().nullable(),
  receivedCurrency: currency.nullable(),
  feeAmount: z.string().nullable(),
  feeCategoryId: z.uuid().nullable(),
  autoPost: z.boolean(),
};

const rule = z.object({
  id: z.uuid(),
  ...template,
  payee: z.string().nullable(),
  notes: z.string().nullable(),
  frequency: z.enum(FREQUENCIES),
  interval: z.number().int(),
  startDate: z.iso.date(),
  endDate: z.iso.date().nullable(),
  nextDate: z.iso.date().nullable().describe("Oldest one waiting, or else the next to come"),
  createdAt: z.iso.datetime(),
});

const item = z.object({
  ruleId: z.uuid(),
  ...template,
  dueDate: z.iso.date(),
  problem: z.string().nullable().describe("Why it could not be recorded automatically"),
});

const handled = z.object({
  ruleId: z.uuid(),
  dueDate: z.iso.date(),
  status: z.enum(OCCURRENCE_STATUSES),
  transactionId: z.uuid().nullable(),
});

const tag = "Recurring";
const params = z.object({ id: z.uuid() });
const noVault = { 404: "`VAULT_NOT_FOUND`" };
const noRule = { 404: "`RULE_NOT_FOUND` or `VAULT_NOT_FOUND`" };
const taken = { ...noRule, 409: "`OCCURRENCE_HANDLED`: already recorded or skipped" };

export const listRulesContract = defineContract({
  method: "get",
  path: "/api/v1/recurring",
  tag,
  summary: "Recurring rules",
  response: z.object({ rules: z.array(rule) }),
  errors: noVault,
});

export const createRuleContract = defineContract({
  method: "post",
  path: "/api/v1/recurring",
  tag,
  summary: "Add a recurring expense, income or transfer",
  description:
    "Due dates are counted from `startDate`, so a monthly rule starting on the 31st falls on the last day of shorter months and returns to the 31st. `startDate` may be up to a year back.",
  body: ruleSchema,
  response: rule,
  status: 201,
  errors: noVault,
});

export const getRuleContract = defineContract({
  method: "get",
  path: "/api/v1/recurring/{id}",
  tag,
  summary: "One rule with its recent history",
  params,
  response: rule.extend({
    occurrences: z
      .array(
        z.object({
          dueDate: z.iso.date(),
          status: z.enum(OCCURRENCE_STATUSES),
          transactionId: z.uuid().nullable(),
          transactionDeleted: z.boolean(),
          problem: z.string().nullable(),
        }),
      )
      .describe("Newest first, at most 50"),
  }),
  errors: noRule,
});

export const replaceRuleContract = defineContract({
  method: "put",
  path: "/api/v1/recurring/{id}",
  tag,
  summary: "Change a rule",
  description:
    "Send the whole rule. Items already waiting take the new details. When the start date, frequency or interval changes, the start date must be after every due date recorded so far.",
  params,
  body: ruleSchema,
  response: rule,
  errors: noRule,
});

export const deleteRuleContract = defineContract({
  method: "delete",
  path: "/api/v1/recurring/{id}",
  tag,
  summary: "Delete a rule, keeping what it recorded",
  params,
  status: 204,
  errors: noRule,
});

export const upcomingContract = defineContract({
  method: "get",
  path: "/api/v1/recurring/upcoming",
  tag,
  summary: "What is waiting and what is coming",
  description:
    "`due` has arrived and waits to be confirmed or skipped. `upcoming` covers the next `days` days.",
  query: upcomingQuerySchema,
  response: z.object({ today: z.iso.date(), due: z.array(item), upcoming: z.array(item) }),
  errors: noVault,
});

export const confirmContract = defineContract({
  method: "post",
  path: "/api/v1/recurring/{id}/confirm",
  tag,
  summary: "Record one due date as a transaction",
  description: "Also works up to 92 days early. It can never be recorded twice.",
  params,
  body: confirmSchema,
  response: handled,
  errors: taken,
});

export const skipContract = defineContract({
  method: "post",
  path: "/api/v1/recurring/{id}/skip",
  tag,
  summary: "Skip one due date",
  params,
  body: occurrenceSchema,
  response: handled,
  errors: taken,
});

export const reopenContract = defineContract({
  method: "post",
  path: "/api/v1/recurring/{id}/reopen",
  tag,
  summary: "Undo a skip, or a recording whose transaction was deleted",
  params,
  body: occurrenceSchema,
  response: handled,
  errors: taken,
});

export const runContract = defineContract({
  method: "post",
  path: "/api/v1/recurring/run",
  tag,
  summary: "Bring recurring items up to date",
  description:
    "Records automatic items that are due. The app can call this when it opens; calling it again changes nothing.",
  response: z.object({
    posted: z.number().int(),
    pending: z.number().int(),
    failed: z.number().int().describe("Pending because automatic recording did not work"),
  }),
  errors: noVault,
});

export const recurringContracts = [
  listRulesContract,
  createRuleContract,
  upcomingContract,
  runContract,
  getRuleContract,
  replaceRuleContract,
  deleteRuleContract,
  confirmContract,
  skipContract,
  reopenContract,
];
