/** The rates a calculation may need, loaded once and looked up by date. */
import { and, asc, inArray, lte } from "drizzle-orm";
import type { Tx } from "@/lib/db";
import { exchangeRates, rateOverrides } from "@/lib/db/schema";
import { scaleRate, type Ratio } from "@/lib/money/convert";
import type { CurrencyCode } from "@/lib/money/currencies";

export type FoundRate = Ratio & {
  /** When the rate was published or set, which may be before the date asked about. */
  date: string;
  source: string;
};

type Entry = { date: string; value: bigint; source: string };

/** The last entry on or before a date, from a list sorted by date. */
function latest(list: Entry[] | undefined, date: string) {
  if (!list) return undefined;
  let low = 0;
  let high = list.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (list[mid]!.date <= date) low = mid + 1;
    else high = mid;
  }
  return list[low - 1];
}

const DOLLAR = scaleRate("1");

export async function loadRates(
  tx: Tx,
  quote: CurrencyCode,
  currencies: CurrencyCode[],
  until: string,
) {
  const published = new Map<string, Entry[]>();
  const own = new Map<string, Entry[]>();
  const add = (map: Map<string, Entry[]>, key: string, entry: Entry) =>
    map.set(key, [...(map.get(key) ?? []), entry]);

  if (currencies.some((c) => c !== quote)) {
    const codes = [...new Set([quote, ...currencies])];
    const rows = await tx
      .select()
      .from(exchangeRates)
      .where(and(inArray(exchangeRates.currency, codes), lte(exchangeRates.date, until)))
      .orderBy(asc(exchangeRates.date));
    for (const row of rows) {
      const list = published.get(row.currency) ?? [];
      list.push({ date: row.date, value: scaleRate(row.perUsd), source: row.source });
      published.set(row.currency, list);
    }
    // Row-level security leaves only this vault's own rates.
    const overrides = await tx
      .select()
      .from(rateOverrides)
      .where(lte(rateOverrides.date, until))
      .orderBy(asc(rateOverrides.date));
    for (const row of overrides) {
      add(own, `${row.currency}:${row.quote}`, {
        date: row.date,
        value: scaleRate(row.rate),
        source: "manual",
      });
    }
  }

  const perUsd = (currency: CurrencyCode, date: string): Entry | undefined =>
    currency === "USD"
      ? { date, value: DOLLAR, source: "" }
      : latest(published.get(currency), date);

  return {
    quote,
    /** How to turn `currency` into the quote currency on a date, if anything is known. */
    on(currency: CurrencyCode, date: string): FoundRate | undefined {
      if (currency === quote) return { num: 1n, den: 1n, date, source: "" };
      const manual = latest(own.get(`${currency}:${quote}`), date);
      if (manual) return { num: manual.value, den: DOLLAR, date: manual.date, source: "manual" };
      const from = perUsd(currency, date);
      const to = perUsd(quote, date);
      if (!from || !to) return undefined;
      return {
        num: to.value,
        den: from.value,
        date: from.date < to.date ? from.date : to.date,
        source: from.source || to.source,
      };
    },
  };
}

export type RateBook = Awaited<ReturnType<typeof loadRates>>;

/** Older than this many days and the figure is marked as out of date. */
const FRESH_DAYS = 4;

export const isStale = (rate: FoundRate, asOf: string) =>
  rate.source !== "manual" && Date.parse(asOf) - Date.parse(rate.date) > FRESH_DAYS * 86_400_000;
