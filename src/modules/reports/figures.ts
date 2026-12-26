/** The sums every report is made of, so that they cannot disagree with each other. */
import { and, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import type { Tx } from "@/lib/db";
import { accounts, entries, splits, transactions } from "@/lib/db/schema";
import { convert } from "@/lib/money/convert";
import type { CurrencyCode } from "@/lib/money/currencies";
import type { RateBook } from "@/modules/rates/book";
import { addDays } from "./ranges";

export type Flow = {
  date: string;
  categoryId: string;
  kind: "income" | "expense";
  /** In the base currency. Spending is positive, and a refund reduces it. */
  amount: bigint;
};

/**
 * Income and spending by day and category, converted at each day's rate. What has no rate is
 * left out and its currency added to `missing`.
 */
export async function loadFlows(
  tx: Tx,
  rates: RateBook,
  from: string,
  to: string,
  missing: Set<CurrencyCode>,
): Promise<Flow[]> {
  const rows = await tx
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
    .where(
      and(isNull(transactions.deletedAt), gte(transactions.date, from), lte(transactions.date, to)),
    )
    .groupBy(transactions.date, entries.currency, splits.categoryId, splits.kind);

  return rows.flatMap(({ date, categoryId, kind, total, currency }) => {
    const held = currency as CurrencyCode;
    const rate = rates.on(held, date);
    if (!rate) {
      missing.add(held);
      return [];
    }
    const amount = convert(BigInt(total), held, rates.quote, rate);
    // Spending is stored as money leaving (negative).
    return [{ date, categoryId, kind, amount: kind === "income" ? amount : -amount }];
  });
}

/**
 * Net worth at the end of each day from `from` to `to`, starting no earlier than the first
 * record. Counts the same accounts as the headline figure, at each day's own rate.
 */
export async function netWorthSeries(
  tx: Tx,
  rates: RateBook,
  from: string,
  to: string,
  missing: Set<CurrencyCode>,
) {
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

  const series: { date: string; amount: bigint }[] = [];
  if (changes.length === 0) return series;
  const balances = new Map<CurrencyCode, bigint>();
  const apply = (row: (typeof changes)[number]) => {
    const held = row.currency as CurrencyCode;
    balances.set(held, (balances.get(held) ?? 0n) + BigInt(row.total));
  };
  const first = changes[0]!.date > from ? changes[0]!.date : from;
  let next = 0;
  while (next < changes.length && changes[next]!.date < first) apply(changes[next++]!);
  for (let date = first; date <= to; date = addDays(date, 1)) {
    while (next < changes.length && changes[next]!.date <= date) apply(changes[next++]!);
    let total = 0n;
    for (const [held, balance] of balances) {
      const rate = balance === 0n ? undefined : rates.on(held, date);
      if (rate) total += convert(balance, held, rates.quote, rate);
      else if (balance !== 0n) missing.add(held);
    }
    series.push({ date, amount: total });
  }
  return series;
}
