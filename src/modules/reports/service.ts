import { z } from "zod";
import type { Tx } from "@/lib/db";
import { inVault } from "@/lib/db/in-vault";
import { accounts, categories, vaults } from "@/lib/db/schema";
import { todayIn } from "@/lib/dates";
import { DomainError } from "@/lib/errors";
import type { CurrencyCode } from "@/lib/money/currencies";
import { toDecimalString } from "@/lib/money/format";
import { loadRates } from "@/modules/rates/book";
import { refreshRates } from "@/modules/rates/refresh";
import { invalid } from "@/modules/transactions/ledger";
import { loadFlows, netWorthSeries, type Flow } from "./figures";
import { addDays, endOfMonth, previousRange, savingsRate, shiftMonth, spanDays } from "./ranges";
import { periodQuerySchema } from "./validation";

/** Reports only read, so there is nothing to collide with. */
const unexpected = () => new DomainError("conflict", "CONFLICT", "Try again");

type Category = typeof categories.$inferSelect;

/** What every report needs first. */
async function prepare(tx: Tx) {
  const [vault] = await tx
    .select({ timezone: vaults.timezone, baseCurrency: vaults.baseCurrency })
    .from(vaults);
  const currency = vault!.baseCurrency as CurrencyCode;
  const today = todayIn(vault!.timezone);
  const rates = await loadRates(
    tx,
    currency,
    // Every currency the vault holds, for the net worth line as well.
    (await tx.selectDistinct({ currency: accounts.currency }).from(accounts)).map(
      (a) => a.currency as CurrencyCode,
    ),
    today,
  );
  const tree = new Map((await tx.select().from(categories)).map((c) => [c.id, c]));
  return {
    currency,
    today,
    rates,
    tree,
    money: (minor: bigint) => toDecimalString(minor, currency),
  };
}

function totalsOf(flows: Flow[]) {
  let income = 0n;
  let expense = 0n;
  for (const flow of flows) {
    if (flow.kind === "income") income += flow.amount;
    else expense += flow.amount;
  }
  return { income, expense };
}

/**
 * One kind's money by category, subcategories inside their parent, largest first. The amounts
 * add up to the period's total, and each matches the transactions filtered by that category.
 */
function breakdown(
  flows: Flow[],
  kind: Flow["kind"],
  tree: Map<string, Category>,
  money: (minor: bigint) => string,
) {
  const tops = new Map<string, { total: bigint; subs: Map<string, bigint> }>();
  let whole = 0n;
  for (const flow of flows) {
    if (flow.kind !== kind) continue;
    const parent = tree.get(flow.categoryId)!.parentId;
    const top = tops.get(parent ?? flow.categoryId) ?? { total: 0n, subs: new Map() };
    tops.set(parent ?? flow.categoryId, top);
    top.total += flow.amount;
    whole += flow.amount;
    if (parent) top.subs.set(flow.categoryId, (top.subs.get(flow.categoryId) ?? 0n) + flow.amount);
  }
  const bySize = <T extends [string, bigint]>(a: T, b: T) =>
    a[1] > b[1] ? -1 : a[1] < b[1] ? 1 : 0;
  return [...tops]
    .filter(([, top]) => top.total !== 0n || top.subs.size > 0)
    .map(([id, top]) => [id, top.total, top.subs] as const)
    .sort((a, b) => bySize([a[0], a[1]], [b[0], b[1]]))
    .map(([categoryId, total, subs]) => {
      const { name, icon, color } = tree.get(categoryId)!;
      return {
        categoryId,
        name,
        icon,
        color,
        amount: money(total),
        share: whole > 0n && total > 0n ? Number((total * 100n) / whole) : null,
        subcategories: [...subs].sort(bySize).map(([id, amount]) => ({
          categoryId: id,
          name: tree.get(id)!.name,
          amount: money(amount),
        })),
      };
    });
}

/** Income and spending over time: by day for up to a month or so, by month beyond that. */
function timeline(flows: Flow[], from: string, to: string, money: (minor: bigint) => string) {
  const granularity: "day" | "month" = spanDays(from, to) <= 31 ? "day" : "month";
  const keyOf = (date: string) => (granularity === "day" ? date : `${date.slice(0, 7)}-01`);
  const buckets = new Map<string, Flow[]>();
  for (let key = keyOf(from); key <= to;) {
    buckets.set(key, []);
    key = granularity === "day" ? addDays(key, 1) : `${shiftMonth(key.slice(0, 7), 1)}-01`;
  }
  for (const flow of flows) buckets.get(keyOf(flow.date))!.push(flow);
  return {
    granularity,
    points: [...buckets].map(([date, inBucket]) => {
      const { income, expense } = totalsOf(inBucket);
      return { date, income: money(income), expense: money(expense) };
    }),
  };
}

/** Five years: enough to look back, and it keeps the daily net worth line a sensible size. */
const MAX_DAYS = 5 * 366;

/**
 * Everything about a date range: totals against the period before, where money came from and
 * went, and how net worth moved. Defaults to this month so far.
 */
export async function getPeriodReport(userId: string, input: z.input<typeof periodQuerySchema>) {
  const query = periodQuerySchema.parse(input);
  await refreshRates(userId);
  return inVault(userId, unexpected, async (tx) => {
    const { currency, today, rates, tree, money } = await prepare(tx);
    const to = query.to ?? today;
    const from = query.from ?? `${to.slice(0, 7)}-01`;
    if (from > to) throw invalid("to", "The end date is before the start date");
    if (spanDays(from, to) > MAX_DAYS) throw invalid("from", "Choose at most five years");

    // A range running past today, such as a whole month, has only happened so far.
    const elapsed = to < today ? to : today;
    const before = previousRange(from, elapsed < from ? to : elapsed);
    const missing = new Set<CurrencyCode>();
    const flows = await loadFlows(tx, rates, from, to, missing);
    const earlier = await loadFlows(tx, rates, before.from, before.to, missing);
    const figures = (of: Flow[]) => {
      const { income, expense } = totalsOf(of);
      return {
        income: money(income),
        expense: money(expense),
        saved: money(income - expense),
        savingsRate: savingsRate(income, expense),
      };
    };
    const netWorth = await netWorthSeries(tx, rates, from, elapsed, missing);

    return {
      currency,
      from,
      to,
      totals: figures(flows),
      previous: { ...before, ...figures(earlier) },
      income: breakdown(flows, "income", tree, money),
      expense: breakdown(flows, "expense", tree, money),
      timeline: timeline(flows, from, to, money),
      netWorth: netWorth.map((p) => ({ date: p.date, amount: money(p.amount) })),
      otherCurrencies: [...missing].sort(),
    };
  });
}

/**
 * The figures behind the dashboard, in the base currency. Income and spending use the rate of
 * the day they happened, so past months never move; net worth uses each day's own rate.
 * Anything without a rate is left out and its currency named.
 */
export async function getOverview(userId: string, options: { months?: number } = {}) {
  const months = options.months ?? 6;
  await refreshRates(userId);
  return inVault(userId, unexpected, async (tx) => {
    const { currency, today, rates, tree, money } = await prepare(tx);
    const month = today.slice(0, 7);
    const range = Array.from({ length: months }, (_, i) => shiftMonth(month, i - months + 1));
    const start = `${range[0]}-01`;
    const missing = new Set<CurrencyCode>();
    const flows = await loadFlows(tx, rates, start, endOfMonth(month), missing);
    const netWorth = await netWorthSeries(tx, rates, start, today, missing);

    return {
      currency,
      month,
      months: range.map((m) => {
        const { income, expense } = totalsOf(flows.filter((f) => f.date.startsWith(m)));
        return {
          month: m,
          income: money(income),
          expense: money(expense),
          savingsRate: savingsRate(income, expense),
        };
      }),
      spending: breakdown(
        flows.filter((f) => f.date.startsWith(month)),
        "expense",
        tree,
        money,
      )
        .filter((c) => !c.amount.startsWith("-") && /[1-9]/.test(c.amount))
        .map(({ categoryId, name, icon, color, amount }) => ({
          categoryId,
          name,
          icon,
          color,
          amount,
        })),
      netWorth: netWorth.map((p) => ({ date: p.date, amount: money(p.amount) })),
      otherCurrencies: [...missing].sort(),
    };
  });
}
