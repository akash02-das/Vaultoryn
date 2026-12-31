import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import type { z } from "zod";
import type { Tx } from "@/lib/db";
import { inVault } from "@/lib/db/in-vault";
import { accounts, entries, goalContributions, goals, transactions, vaults } from "@/lib/db/schema";
import { todayIn } from "@/lib/dates";
import { DomainError } from "@/lib/errors";
import { convert } from "@/lib/money/convert";
import type { CurrencyCode } from "@/lib/money/currencies";
import { toDecimalString } from "@/lib/money/format";
import { parseAmount } from "@/lib/money/parse";
import { monthOf, periodOf } from "@/modules/budgets/periods";
import { loadRates } from "@/modules/rates/book";
import { refreshRates } from "@/modules/rates/refresh";
import { invalid, keyReused, positive } from "@/modules/transactions/ledger";
import { plan } from "./plan";
import { contributionSchema, goalSchema } from "./validation";

type Goal = typeof goals.$inferSelect;
type Input = z.output<typeof goalSchema>;

const HISTORY_LIMIT = 100;
/** A debt's balance is money owed, so it cannot be savings. */
const DEBT_TYPES = ["credit_card", "loan"];

const goalNotFound = () => new DomainError("not_found", "GOAL_NOT_FOUND", "Goal not found");
const contributionNotFound = () =>
  new DomainError("not_found", "CONTRIBUTION_NOT_FOUND", "Contribution not found");
const accountTaken = () =>
  new DomainError("conflict", "ACCOUNT_HAS_GOAL", "Another goal already uses this account");

async function settings(tx: Tx) {
  const [vault] = await tx
    .select({
      base: vaults.baseCurrency,
      timezone: vaults.timezone,
      startDay: vaults.monthStartDay,
    })
    .from(vaults);
  const today = todayIn(vault!.timezone);
  const month = periodOf(monthOf(today, vault!.startDay), vault!.startDay);
  return {
    base: vault!.base as CurrencyCode,
    startDay: vault!.startDay,
    today,
    monthStart: month.from,
  };
}

type Settings = Awaited<ReturnType<typeof settings>>;

/**
 * What is saved now and what was saved before this budget month, in the goal's currency. Null
 * when a linked account's currency has no known rate.
 */
async function savings(tx: Tx, goal: Goal, { today, monthStart }: Settings) {
  const currency = goal.currency as CurrencyCode;
  if (goal.accountId === null) {
    const [row] = await tx
      .select({
        saved: sql<string>`coalesce(sum(${goalContributions.amountMinor}), 0)::text`,
        before: sql<string>`coalesce(sum(${goalContributions.amountMinor}) filter (where ${goalContributions.date} < ${monthStart}), 0)::text`,
      })
      .from(goalContributions)
      .where(eq(goalContributions.goalId, goal.id));
    return { saved: BigInt(row!.saved), before: BigInt(row!.before) };
  }

  const [row] = await tx
    .select({
      saved: sql<string>`coalesce(sum(${entries.amountMinor}), 0)::text`,
      // An opening balance was there already, whenever it is dated.
      before: sql<string>`coalesce(sum(${entries.amountMinor}) filter (where ${transactions.date} < ${monthStart} or ${transactions.type} = 'opening'), 0)::text`,
    })
    .from(entries)
    .innerJoin(transactions, eq(transactions.id, entries.transactionId))
    .where(and(eq(entries.accountId, goal.accountId), isNull(transactions.deletedAt)));
  const from = goal.accountCurrency as CurrencyCode;
  const rate = (await loadRates(tx, currency, [from], today)).on(from, today);
  const saved = BigInt(row!.saved);
  const before = BigInt(row!.before);
  if (!rate) {
    // Nothing to convert is nothing to miss.
    return saved === 0n && before === 0n ? { saved, before } : null;
  }
  // One rate for both, so that a rate moving is never counted as money added.
  return {
    saved: convert(saved, from, currency, rate),
    before: convert(before, from, currency, rate),
  };
}

async function describe(tx: Tx, goal: Goal, context: Settings) {
  const currency = goal.currency as CurrencyCode;
  const money = (minor: bigint | null | undefined) =>
    minor === null || minor === undefined ? null : toDecimalString(minor, currency);
  const found = await savings(tx, goal, context);
  const figures =
    found &&
    plan({
      target: goal.targetMinor,
      saved: found.saved,
      savedBefore: found.before,
      targetDate: goal.targetDate,
      today: context.today,
      startDay: context.startDay,
    });
  return {
    id: goal.id,
    name: goal.name,
    targetAmount: toDecimalString(goal.targetMinor, currency),
    currency,
    targetDate: goal.targetDate,
    accountId: goal.accountId,
    notes: goal.notes,
    archived: goal.archivedAt !== null,
    status: figures?.status ?? null,
    saved: money(found?.saved),
    remaining: money(figures?.remaining),
    percent: figures?.percent ?? null,
    addedThisMonth: money(figures?.addedThisMonth),
    monthsLeft: figures?.monthsLeft ?? null,
    monthly: money(figures?.monthly),
    stillThisMonth: money(figures?.stillThisMonth),
  };
}

async function findGoal(tx: Tx, id: string, lock = false) {
  const query = tx.select().from(goals).where(eq(goals.id, id));
  // Another vault's goal is invisible here, so it reads the same as a missing one.
  const [goal] = lock ? await query.for("update") : await query;
  if (!goal) throw goalNotFound();
  return goal;
}

export async function listGoals(userId: string, includeArchived = false) {
  await refreshRates(userId);
  return inVault(userId, accountTaken, async (tx) => {
    const context = await settings(tx);
    const rows = await tx
      .select()
      .from(goals)
      .where(includeArchived ? undefined : isNull(goals.archivedAt))
      // Soonest first; those without a date last.
      .orderBy(asc(goals.targetDate), asc(sql`lower(${goals.name})`), asc(goals.id));
    const list = [];
    for (const row of rows) list.push(await describe(tx, row, context));

    const active = list.filter((goal) => !goal.archived);
    const rates = await loadRates(
      tx,
      context.base,
      active.map((goal) => goal.currency),
      context.today,
    );
    const missing = new Set<CurrencyCode>();
    let monthly = 0n;
    let stillThisMonth = 0n;
    for (const goal of active) {
      // Without a rate from the account's currency to the goal's, there is no figure to add.
      if (goal.saved === null) {
        missing.add(rows.find((row) => row.id === goal.id)!.accountCurrency as CurrencyCode);
      }
      if (goal.monthly === null) continue;
      const rate = rates.on(goal.currency, context.today);
      if (!rate) {
        missing.add(goal.currency);
        continue;
      }
      const inBase = (text: string) => {
        const minor = parseAmount(text, goal.currency);
        return convert(minor.ok ? minor.minor : 0n, goal.currency, context.base, rate);
      };
      monthly += inBase(goal.monthly);
      stillThisMonth += inBase(goal.stillThisMonth!);
    }
    return {
      goals: list,
      totals: {
        currency: context.base,
        monthly: toDecimalString(monthly, context.base),
        stillThisMonth: toDecimalString(stillThisMonth, context.base),
      },
      missingCurrencies: [...missing],
    };
  });
}

async function withHistory(tx: Tx, goal: Goal, context: Settings) {
  const history = await tx
    .select()
    .from(goalContributions)
    .where(eq(goalContributions.goalId, goal.id))
    .orderBy(desc(goalContributions.date), desc(goalContributions.id))
    .limit(HISTORY_LIMIT);
  return {
    ...(await describe(tx, goal, context)),
    contributions: history.map((row) => ({
      id: row.id,
      amount: toDecimalString(row.amountMinor, goal.currency as CurrencyCode),
      date: row.date,
      notes: row.notes,
    })),
  };
}

export async function getGoal(userId: string, id: string) {
  await refreshRates(userId);
  return inVault(userId, accountTaken, async (tx) =>
    withHistory(tx, await findGoal(tx, id), await settings(tx)),
  );
}

async function hasContributions(tx: Tx, goalId: string) {
  const [row] = await tx
    .select({ id: goalContributions.id })
    .from(goalContributions)
    .where(eq(goalContributions.goalId, goalId))
    .limit(1);
  return row !== undefined;
}

/** Checks a goal against the vault and turns it into columns. */
async function toColumns(tx: Tx, input: Input, keptAccountId?: string | null) {
  let accountCurrency: string | null = null;
  if (input.accountId !== null) {
    const [account] = await tx
      .select()
      .from(accounts)
      .where(eq(accounts.id, input.accountId))
      .for("share");
    if (!account) throw invalid("accountId", "That account does not exist");
    if (account.archivedAt && account.id !== keptAccountId) {
      throw invalid("accountId", "That account is archived");
    }
    if (DEBT_TYPES.includes(account.type) && account.id !== keptAccountId) {
      throw invalid("accountId", "Choose an account you save in, not a card or loan");
    }
    accountCurrency = account.currency;
  }
  return {
    name: input.name,
    targetMinor: positive("targetAmount", input.targetAmount, input.currency),
    currency: input.currency,
    targetDate: input.targetDate,
    accountId: input.accountId,
    accountCurrency,
    notes: input.notes,
  };
}

function assertNotPast(targetDate: string | null, context: Settings) {
  if (targetDate !== null && targetDate < context.today) {
    throw invalid("targetDate", "Choose a date from today on");
  }
}

export function createGoal(userId: string, input: z.input<typeof goalSchema>) {
  const data = goalSchema.parse(input);
  return inVault(userId, accountTaken, async (tx, { vaultId }) => {
    const context = await settings(tx);
    assertNotPast(data.targetDate, context);
    const [row] = await tx
      .insert(goals)
      .values({ vaultId, ...(await toColumns(tx, data)) })
      .returning();
    return describe(tx, row!, context);
  });
}

export function replaceGoal(userId: string, id: string, input: z.input<typeof goalSchema>) {
  const data = goalSchema.parse(input);
  return inVault(userId, accountTaken, async (tx) => {
    const old = await findGoal(tx, id, true);
    const context = await settings(tx);
    // A date that has since passed can stay; a new one cannot be in the past.
    if (data.targetDate !== old.targetDate) assertNotPast(data.targetDate, context);
    if (await hasContributions(tx, id)) {
      if (data.currency !== old.currency) {
        throw invalid("currency", "Remove the contributions before changing the currency");
      }
      if (data.accountId !== null) {
        throw invalid("accountId", "Remove the contributions before linking an account");
      }
    }
    const [row] = await tx
      .update(goals)
      .set({ ...(await toColumns(tx, data, old.accountId)), updatedAt: new Date() })
      .where(eq(goals.id, id))
      .returning();
    return describe(tx, row!, context);
  });
}

export function setGoalArchived(userId: string, id: string, archived: boolean) {
  return inVault(userId, accountTaken, async (tx) => {
    const goal = await findGoal(tx, id, true);
    // Archiving twice keeps the original time.
    if (archived !== (goal.archivedAt !== null)) {
      await tx
        .update(goals)
        .set({ archivedAt: archived ? new Date() : null, updatedAt: new Date() })
        .where(eq(goals.id, id));
    }
    return describe(tx, await findGoal(tx, id), await settings(tx));
  });
}

export function deleteGoal(userId: string, id: string) {
  return inVault(userId, accountTaken, async (tx) => {
    await findGoal(tx, id, true);
    await tx.delete(goals).where(eq(goals.id, id));
  });
}

/** What is saved must never fall below nothing. */
async function assertNotOverdrawn(tx: Tx, goalId: string) {
  const [row] = await tx
    .select({ total: sql<string>`coalesce(sum(${goalContributions.amountMinor}), 0)::text` })
    .from(goalContributions)
    .where(eq(goalContributions.goalId, goalId));
  if (BigInt(row!.total) < 0n) {
    throw invalid("amount", "That is more than has been saved for this goal");
  }
}

export function addContribution(
  userId: string,
  goalId: string,
  input: z.input<typeof contributionSchema>,
) {
  const data = contributionSchema.parse(input);
  return inVault(userId, keyReused, async (tx, { vaultId }) => {
    // The lock makes two contributions to one goal happen one after the other.
    const goal = await findGoal(tx, goalId, true);
    const context = await settings(tx);
    if (goal.accountId !== null) {
      throw new DomainError(
        "conflict",
        "GOAL_FOLLOWS_ACCOUNT",
        "This goal follows its account. Move money into the account instead.",
      );
    }
    const parsed = parseAmount(data.amount, goal.currency as CurrencyCode);
    if (!parsed.ok) throw invalid("amount", parsed.error);
    if (parsed.minor === 0n) throw invalid("amount", "Enter an amount other than zero");

    if (data.idempotencyKey) {
      const [earlier] = await tx
        .select()
        .from(goalContributions)
        .where(eq(goalContributions.idempotencyKey, data.idempotencyKey));
      if (earlier) {
        const same =
          earlier.goalId === goalId &&
          earlier.amountMinor === parsed.minor &&
          (data.date === undefined || earlier.date === data.date);
        if (!same) throw keyReused();
        return withHistory(tx, goal, context);
      }
    }

    const date = data.date ?? context.today;
    if (date > context.today) throw invalid("date", "The date cannot be in the future");
    await tx.insert(goalContributions).values({
      vaultId,
      goalId,
      amountMinor: parsed.minor,
      date,
      notes: data.notes,
      idempotencyKey: data.idempotencyKey,
    });
    await assertNotOverdrawn(tx, goalId);
    return withHistory(tx, goal, context);
  });
}

export function removeContribution(userId: string, goalId: string, contributionId: string) {
  return inVault(userId, keyReused, async (tx) => {
    await findGoal(tx, goalId, true);
    const removed = await tx
      .delete(goalContributions)
      .where(and(eq(goalContributions.id, contributionId), eq(goalContributions.goalId, goalId)))
      .returning({ id: goalContributions.id });
    if (removed.length === 0) throw contributionNotFound();
    await assertNotOverdrawn(tx, goalId);
  });
}
