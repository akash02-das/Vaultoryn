import { and, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { inVault } from "@/lib/db/in-vault";
import { accounts, categories, entries, splits, transactions, vaults } from "@/lib/db/schema";
import { todayIn } from "@/lib/dates";
import { DomainError } from "@/lib/errors";
import { convert } from "@/lib/money/convert";
import type { CurrencyCode } from "@/lib/money/currencies";
import { toDecimalString } from "@/lib/money/format";
import { loadRates } from "@/modules/rates/book";
import { refreshRates } from "@/modules/rates/refresh";

/** Reports only read, so there is nothing to collide with. */
const unexpected = () => new DomainError("conflict", "CONFLICT", "Try again");

/** "2026-03" moved by a number of months. */
function shiftMonth(month: string, by: number) {
  const [year, index] = month.split("-").map(Number);
  return new Date(Date.UTC(year!, index! - 1 + by, 1)).toISOString().slice(0, 7);
}

const nextDay = (date: string) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/**
 * The figures behind the dashboard, in the base currency. Income and spending use the rate of
 * the day they happened, so past months never move; net worth uses each day's own rate.
 * Anything without a rate is left out and its currency named.
 */
export async function getOverview(userId: string, options: { months?: number } = {}) {
  const months = options.months ?? 6;
  await refreshRates(userId);
  return inVault(userId, unexpected, async (tx) => {
    const [vault] = await tx
      .select({ timezone: vaults.timezone, baseCurrency: vaults.baseCurrency })
      .from(vaults);
    const currency = vault!.baseCurrency as CurrencyCode;
    const today = todayIn(vault!.timezone);
    const month = today.slice(0, 7);
    const range = Array.from({ length: months }, (_, i) => shiftMonth(month, i - months + 1));
    const start = `${range[0]}-01`;
    const money = (minor: bigint) => toDecimalString(minor, currency);

    const flows = await tx
      .select({
        date: transactions.date,
        currency: entries.currency,
        categoryId: splits.categoryId,
        kind: splits.kind,
        total: sql<string>`sum(${splits.amountMinor})::text`,
      })
      .from(splits)
      .innerJoin(transactions, eq(transactions.id, splits.transactionId))
      // The one entry the splits describe. A transfer with a fee has three entries, and joining
      // them all would count the fee three times.
      .innerJoin(
        entries,
        and(eq(entries.transactionId, transactions.id), inArray(entries.role, ["main", "fee"])),
      )
      .where(and(isNull(transactions.deletedAt), gte(transactions.date, start)))
      .groupBy(transactions.date, entries.currency, splits.categoryId, splits.kind);
    const rates = await loadRates(
      tx,
      currency,
      // Every currency the vault holds, for the net worth line as well.
      (await tx.selectDistinct({ currency: accounts.currency }).from(accounts)).map(
        (a) => a.currency as CurrencyCode,
      ),
      today,
    );
    const missing = new Set<CurrencyCode>();

    const totals = new Map(range.map((m) => [m, { income: 0n, expense: 0n }]));
    const spent = new Map<string, bigint>();
    const tree = new Map((await tx.select().from(categories)).map((c) => [c.id, c]));
    for (const row of flows) {
      const rowMonth = row.date.slice(0, 7);
      const bucket = totals.get(rowMonth);
      if (!bucket) continue;
      const from = row.currency as CurrencyCode;
      const rate = rates.on(from, row.date);
      if (!rate) {
        missing.add(from);
        continue;
      }
      const amount = convert(BigInt(row.total), from, currency, rate);
      if (row.kind === "income") {
        bucket.income += amount;
        continue;
      }
      // Stored as money leaving (negative); refunds are positive and reduce the total.
      bucket.expense -= amount;
      if (rowMonth !== month) continue;
      const top = tree.get(row.categoryId)!.parentId ?? row.categoryId;
      spent.set(top, (spent.get(top) ?? 0n) - amount);
    }

    // Net worth over time: the same accounts as the headline figure.
    const changes = await tx
      .select({
        date: transactions.date,
        currency: entries.currency,
        total: sql<string>`sum(${entries.amountMinor})::text`,
      })
      .from(entries)
      .innerJoin(transactions, eq(transactions.id, entries.transactionId))
      .innerJoin(accounts, eq(accounts.id, entries.accountId))
      .where(
        and(
          isNull(transactions.deletedAt),
          isNull(accounts.archivedAt),
          eq(accounts.includeInNetWorth, true),
        ),
      )
      .groupBy(transactions.date, entries.currency)
      .orderBy(transactions.date);

    const netWorth: { date: string; amount: string }[] = [];
    if (changes.length > 0) {
      const balances = new Map<CurrencyCode, bigint>();
      const apply = (row: (typeof changes)[number]) => {
        const held = row.currency as CurrencyCode;
        balances.set(held, (balances.get(held) ?? 0n) + BigInt(row.total));
      };
      const first = changes[0]!.date > start ? changes[0]!.date : start;
      let next = 0;
      while (next < changes.length && changes[next]!.date < first) apply(changes[next++]!);
      for (let date = first; date <= today; date = nextDay(date)) {
        while (next < changes.length && changes[next]!.date <= date) apply(changes[next++]!);
        let total = 0n;
        for (const [held, balance] of balances) {
          const rate = balance === 0n ? undefined : rates.on(held, date);
          if (rate) total += convert(balance, held, currency, rate);
          else if (balance !== 0n) missing.add(held);
        }
        netWorth.push({ date, amount: money(total) });
      }
    }

    return {
      currency,
      month,
      months: range.map((m) => ({
        month: m,
        income: money(totals.get(m)!.income),
        expense: money(totals.get(m)!.expense),
      })),
      spending: [...spent]
        .filter(([, amount]) => amount > 0n)
        .sort(([, a], [, b]) => (a > b ? -1 : a < b ? 1 : 0))
        .map(([categoryId, amount]) => {
          const { name, icon, color } = tree.get(categoryId)!;
          return { categoryId, name, icon, color, amount: money(amount) };
        }),
      netWorth,
      otherCurrencies: [...missing].sort(),
    };
  });
}
