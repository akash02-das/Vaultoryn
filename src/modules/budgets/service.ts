import { and, between, eq, inArray, isNull, lte, sql } from "drizzle-orm";
import type { z } from "zod";
import type { Tx } from "@/lib/db";
import { inVault } from "@/lib/db/in-vault";
import { budgets, categories, entries, splits, transactions, vaults } from "@/lib/db/schema";
import { todayIn } from "@/lib/dates";
import { DomainError } from "@/lib/errors";
import { convert } from "@/lib/money/convert";
import type { CurrencyCode } from "@/lib/money/currencies";
import { toDecimalString } from "@/lib/money/format";
import { loadRates, type RateBook } from "@/modules/rates/book";
import { refreshRates } from "@/modules/rates/refresh";
import { positive, usableCategory } from "@/modules/transactions/ledger";
import { daysBetween, monthOf, periodOf, shiftMonth } from "./periods";
import { copyBudgetsSchema, setBudgetSchema } from "./validation";

/** Two requests budgeting the same category at once: the upsert settles it, so this is rare. */
const unexpected = () => new DomainError("conflict", "CONFLICT", "Try again");

/** A budget this close to its limit is flagged. */
const NEAR_PERCENT = 80n;

type Row = typeof budgets.$inferSelect;

async function settings(tx: Tx) {
  const [vault] = await tx
    .select({
      base: vaults.baseCurrency,
      timezone: vaults.timezone,
      startDay: vaults.monthStartDay,
    })
    .from(vaults);
  const today = todayIn(vault!.timezone);
  return {
    base: vault!.base as CurrencyCode,
    startDay: vault!.startDay,
    today,
    current: monthOf(today, vault!.startDay),
  };
}

/** `month` is stored as the first of the month, whatever day the budget month starts on. */
const stored = (month: string) => `${month}-01`;

/** Money spent per category in each budget month, in the base currency. */
async function spending(
  tx: Tx,
  rates: RateBook,
  from: string,
  to: string,
  startDay: number,
  missing: Set<CurrencyCode>,
) {
  const rows = await tx
    .select({
      date: transactions.date,
      currency: entries.currency,
      categoryId: splits.categoryId,
      total: sql<string>`sum(${splits.amountMinor})::text`,
    })
    .from(splits)
    .innerJoin(transactions, eq(transactions.id, splits.transactionId))
    // As in reports: the one entry the splits describe.
    .innerJoin(
      entries,
      and(eq(entries.transactionId, transactions.id), inArray(entries.role, ["main", "fee"])),
    )
    .where(
      and(
        isNull(transactions.deletedAt),
        eq(splits.kind, "expense"),
        between(transactions.date, from, to),
      ),
    )
    .groupBy(transactions.date, entries.currency, splits.categoryId);

  const months = new Map<string, Map<string, bigint>>();
  for (const row of rows) {
    const currency = row.currency as CurrencyCode;
    const rate = rates.on(currency, row.date);
    if (!rate) {
      missing.add(currency);
      continue;
    }
    const month = monthOf(row.date, startDay);
    const byCategory = months.get(month) ?? new Map<string, bigint>();
    months.set(month, byCategory);
    // Stored as money leaving (negative); refunds are positive and reduce the total.
    const spent = -convert(BigInt(row.total), currency, rates.quote, rate);
    byCategory.set(row.categoryId, (byCategory.get(row.categoryId) ?? 0n) + spent);
  }
  return months;
}

/**
 * A month's budgets with what has been spent against each. Limits and spending are in the base
 * currency. Spending uses the rate of its own day; a limit set in another currency uses the
 * latest rate within its month. Whatever has no rate is named in `missingCurrencies`.
 */
export async function getBudgets(userId: string, requested?: string) {
  await refreshRates(userId);
  return inVault(userId, unexpected, async (tx) => {
    const { base, startDay, today, current } = await settings(tx);
    const month = requested ?? current;
    const period = periodOf(month, startDay);

    const rows = await tx
      .select()
      .from(budgets)
      .where(lte(budgets.month, stored(month)));
    const byMonth = new Map(rows.map((r) => [`${r.categoryId}:${r.month.slice(0, 7)}`, r]));
    const shown = rows.filter((r) => r.month === stored(month));

    /** A budget and the unbroken run of earlier months that roll into it, oldest first. */
    const chain = (row: Row) => {
      const run = [row];
      while (run[0]!.rollover) {
        const earlier = byMonth.get(
          `${row.categoryId}:${shiftMonth(run[0]!.month.slice(0, 7), -1)}`,
        );
        if (!earlier) break;
        run.unshift(earlier);
      }
      return run;
    };
    const chains = shown.map(chain);
    const earliest = chains.reduce(
      (first, run) => (run[0]!.month < first ? run[0]!.month : first),
      stored(month),
    );

    const tree = new Map((await tx.select().from(categories)).map((c) => [c.id, c]));
    const currencies = new Set<CurrencyCode>(rows.map((r) => r.currency as CurrencyCode));
    const { rows: held } = await tx.execute<{ currency: CurrencyCode }>(
      sql`select distinct currency from accounts`,
    );
    held.forEach((a) => currencies.add(a.currency));
    const rates = await loadRates(tx, base, [...currencies], today);
    const missing = new Set<CurrencyCode>();
    const spent = await spending(
      tx,
      rates,
      periodOf(earliest.slice(0, 7), startDay).from,
      period.to,
      startDay,
      missing,
    );

    /** Spending in a category and everything under it. */
    const spentOn = (categoryId: string, inMonth: string) => {
      let total = 0n;
      for (const [id, amount] of spent.get(inMonth) ?? []) {
        if (id === categoryId || tree.get(id)?.parentId === categoryId) total += amount;
      }
      return total;
    };
    const limitOf = (row: Row) => {
      const currency = row.currency as CurrencyCode;
      const end = periodOf(row.month.slice(0, 7), startDay).to;
      const rate = rates.on(currency, end < today ? end : today);
      if (!rate) {
        missing.add(currency);
        return null;
      }
      return convert(row.amountMinor, currency, base, rate);
    };

    const figures = chains.map((run) => {
      const row = run.at(-1)!;
      let carried = 0n;
      for (const earlier of run.slice(0, -1)) {
        const left =
          (limitOf(earlier) ?? 0n) + carried - spentOn(row.categoryId, earlier.month.slice(0, 7));
        // Only what was not used moves on; overspending is not taken from the next month.
        carried = left > 0n ? left : 0n;
      }
      return { row, carried, limit: limitOf(row), spent: spentOn(row.categoryId, month) };
    });

    // A subcategory budget inside a budgeted category is part of it, not extra.
    const budgeted = new Set(shown.map((r) => r.categoryId));
    const covered = (id: string) => {
      const parent = tree.get(id)?.parentId;
      return budgeted.has(id) || (!!parent && budgeted.has(parent));
    };
    const top = figures.filter((f) => {
      const parent = tree.get(f.row.categoryId)!.parentId;
      return !parent || !budgeted.has(parent);
    });
    const sum = (values: bigint[]) => values.reduce((a, b) => a + b, 0n);
    const money = (minor: bigint) => toDecimalString(minor, base);
    const limits = sum(top.map((f) => f.limit ?? 0n));
    const carried = sum(top.map((f) => f.carried));
    const spentInBudgets = sum(top.map((f) => f.spent));
    const unbudgeted = sum(
      [...(spent.get(month) ?? [])].filter(([id]) => !covered(id)).map(([, amount]) => amount),
    );

    const state = today < period.from ? "upcoming" : today > period.to ? "past" : "current";
    return {
      month,
      period: {
        ...period,
        state: state as "upcoming" | "past" | "current",
        days: daysBetween(period.from, period.to),
        daysLeft:
          state === "past" ? 0 : daysBetween(state === "current" ? today : period.from, period.to),
      },
      currency: base,
      totals: {
        limit: money(limits),
        carried: money(carried),
        spent: money(spentInBudgets),
        remaining: money(limits + carried - spentInBudgets),
        unbudgetedSpent: money(unbudgeted),
      },
      missingCurrencies: [...missing].sort(),
      budgets: figures
        .map(({ row, carried, limit, spent }) => {
          const category = tree.get(row.categoryId)!;
          const available = limit === null ? null : limit + carried;
          let status: "ok" | "near" | "over" | null = null;
          if (available !== null) {
            if (spent > available) status = "over";
            else status = spent * 100n >= available * NEAR_PERCENT ? "near" : "ok";
          }
          return {
            id: row.id,
            categoryId: category.id,
            parentId: category.parentId,
            name: category.name,
            icon: category.icon,
            color: category.color,
            position: category.position,
            archived: category.archivedAt !== null,
            amount: toDecimalString(row.amountMinor, row.currency as CurrencyCode),
            currency: row.currency as CurrencyCode,
            rollover: row.rollover,
            limit: limit === null ? null : money(limit),
            carried: money(carried),
            spent: money(spent),
            remaining: available === null ? null : money(available - spent),
            percent:
              available === null || available <= 0n || spent < 0n
                ? null
                : Number((spent * 100n) / available),
            status,
          };
        })
        .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name)),
    };
  });
}

const present = (row: Row) => ({
  id: row.id,
  categoryId: row.categoryId,
  month: row.month.slice(0, 7),
  amount: toDecimalString(row.amountMinor, row.currency as CurrencyCode),
  currency: row.currency as CurrencyCode,
  rollover: row.rollover,
});

/** Sets a category's limit for a month, replacing the one already there. */
export function setBudget(userId: string, input: z.input<typeof setBudgetSchema>) {
  const data = setBudgetSchema.parse(input);
  return inVault(userId, unexpected, async (tx, { vaultId }) => {
    const { base, current } = await settings(tx);
    const month = stored(data.month ?? current);
    const [existing] = await tx
      .select()
      .from(budgets)
      .where(and(eq(budgets.categoryId, data.categoryId), eq(budgets.month, month)));
    await usableCategory(
      tx,
      "categoryId",
      data.categoryId,
      "expense",
      // A budget made before its category was archived can still be corrected.
      existing?.categoryId,
    );
    const values = {
      amountMinor: positive("amount", data.amount, base),
      currency: base,
      ...(data.rollover === undefined ? {} : { rollover: data.rollover }),
    };
    const [row] = await tx
      .insert(budgets)
      .values({ vaultId, categoryId: data.categoryId, month, ...values })
      .onConflictDoUpdate({
        target: [budgets.vaultId, budgets.categoryId, budgets.month],
        set: { ...values, updatedAt: new Date() },
      })
      .returning();
    return present(row!);
  });
}

export function removeBudget(userId: string, id: string) {
  return inVault(userId, unexpected, async (tx) => {
    const removed = await tx.delete(budgets).where(eq(budgets.id, id)).returning();
    if (!removed.length) {
      throw new DomainError("not_found", "BUDGET_NOT_FOUND", "Budget not found");
    }
  });
}

/**
 * Copies the previous month's budgets into a month. Budgets already there are left alone, as
 * are archived categories, so it is safe to repeat.
 */
export function copyBudgets(userId: string, input: z.input<typeof copyBudgetsSchema>) {
  const data = copyBudgetsSchema.parse(input);
  return inVault(userId, unexpected, async (tx, { vaultId }) => {
    const { current } = await settings(tx);
    const month = data.month ?? current;
    const previous = await tx
      .select({ budget: budgets })
      .from(budgets)
      .innerJoin(categories, eq(categories.id, budgets.categoryId))
      .where(and(eq(budgets.month, stored(shiftMonth(month, -1))), isNull(categories.archivedAt)));
    if (previous.length === 0) return { month, copied: 0 };
    const added = await tx
      .insert(budgets)
      .values(
        previous.map(({ budget }) => ({
          vaultId,
          categoryId: budget.categoryId,
          month: stored(month),
          amountMinor: budget.amountMinor,
          currency: budget.currency,
          rollover: budget.rollover,
        })),
      )
      .onConflictDoNothing()
      .returning({ id: budgets.id });
    return { month, copied: added.length };
  });
}
