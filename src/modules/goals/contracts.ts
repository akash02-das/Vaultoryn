import { z } from "zod";
import { defineContract } from "@/lib/api/contract";
import { CURRENCY_CODES } from "@/lib/money/currencies";
import { contributionSchema, goalQuerySchema, goalSchema } from "./validation";

const currency = z.enum(CURRENCY_CODES);
const money = z.string().describe("Decimal string in the goal's currency");

const goal = z.object({
  id: z.uuid(),
  name: z.string(),
  targetAmount: z.string(),
  currency,
  targetDate: z.iso.date().nullable(),
  accountId: z.uuid().nullable(),
  notes: z.string().nullable(),
  archived: z.boolean(),
  status: z
    .enum(["reached", "overdue", "active"])
    .nullable()
    .describe("Null, like the figures below, when no exchange rate is known"),
  saved: money.nullable(),
  remaining: money.nullable(),
  percent: z.number().int().nullable(),
  addedThisMonth: money.nullable(),
  monthsLeft: z.number().int().nullable().describe("Budget months, this one included"),
  monthly: money.nullable().describe("To set aside each month to arrive in time"),
  stillThisMonth: money.nullable().describe("`monthly` less what was added this month"),
});

const detail = goal.extend({
  contributions: z
    .array(
      z.object({ id: z.uuid(), amount: money, date: z.iso.date(), notes: z.string().nullable() }),
    )
    .describe("Newest first, at most 100"),
});

const tag = "Savings goals";
const params = z.object({ id: z.uuid() });
const noVault = { 404: "`VAULT_NOT_FOUND`" };
const noGoal = { 404: "`GOAL_NOT_FOUND` or `VAULT_NOT_FOUND`" };
const taken = "`ACCOUNT_HAS_GOAL`: another goal that is not archived uses the account";

export const listGoalsContract = defineContract({
  method: "get",
  path: "/api/v1/goals",
  tag,
  summary: "Savings goals and what to set aside",
  description:
    "Soonest target date first. A goal with an account counts that account's balance, converted at today's rate. `totals` adds the monthly figures in the base currency.",
  query: goalQuerySchema,
  response: z.object({
    goals: z.array(goal),
    totals: z.object({ currency, monthly: z.string(), stillThisMonth: z.string() }),
    missingCurrencies: z.array(currency).describe("No rate known, so left out"),
  }),
  errors: noVault,
});

export const createGoalContract = defineContract({
  method: "post",
  path: "/api/v1/goals",
  tag,
  summary: "Add a savings goal",
  body: goalSchema,
  response: goal,
  status: 201,
  errors: { ...noVault, 409: taken },
});

export const getGoalContract = defineContract({
  method: "get",
  path: "/api/v1/goals/{id}",
  tag,
  summary: "One goal with its contributions",
  params,
  response: detail,
  errors: noGoal,
});

export const replaceGoalContract = defineContract({
  method: "put",
  path: "/api/v1/goals/{id}",
  tag,
  summary: "Change a goal",
  description:
    "Send the whole goal. Once it has contributions, its currency cannot change and no account can be linked.",
  params,
  body: goalSchema,
  response: goal,
  errors: { ...noGoal, 409: taken },
});

export const deleteGoalContract = defineContract({
  method: "delete",
  path: "/api/v1/goals/{id}",
  tag,
  summary: "Delete a goal and its contributions",
  description: "Accounts and transactions are not touched.",
  params,
  status: 204,
  errors: noGoal,
});

export const archiveGoalContract = defineContract({
  method: "post",
  path: "/api/v1/goals/{id}/archive",
  tag,
  summary: "Put a finished or abandoned goal away",
  params,
  response: goal,
  errors: noGoal,
});

export const restoreGoalContract = defineContract({
  method: "post",
  path: "/api/v1/goals/{id}/restore",
  tag,
  summary: "Bring back an archived goal",
  params,
  response: goal,
  errors: { ...noGoal, 409: taken },
});

export const addContributionContract = defineContract({
  method: "post",
  path: "/api/v1/goals/{id}/contributions",
  tag,
  summary: "Set money aside, or take some back",
  description:
    "A note of what you have put by. It moves no money and is not a transaction. Not for goals that follow an account.",
  params,
  body: contributionSchema,
  response: detail,
  status: 201,
  errors: { ...noGoal, 409: "`GOAL_FOLLOWS_ACCOUNT` or `IDEMPOTENCY_KEY_REUSED`" },
});

export const removeContributionContract = defineContract({
  method: "delete",
  path: "/api/v1/goals/{id}/contributions/{contributionId}",
  tag,
  summary: "Remove a contribution entered by mistake",
  params: z.object({ id: z.uuid(), contributionId: z.uuid() }),
  status: 204,
  errors: { 404: "`GOAL_NOT_FOUND`, `CONTRIBUTION_NOT_FOUND` or `VAULT_NOT_FOUND`" },
});

export const goalContracts = [
  listGoalsContract,
  createGoalContract,
  getGoalContract,
  replaceGoalContract,
  deleteGoalContract,
  archiveGoalContract,
  restoreGoalContract,
  addContributionContract,
  removeContributionContract,
];
