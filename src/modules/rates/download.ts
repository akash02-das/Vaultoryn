import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { exchangeRates } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { download } from "./providers";

/** Not again for an hour: today's rate may simply not be published yet, or a source is down. */
const WAIT = 60 * 60 * 1000;
/** History is not fetched from further back than this. */
const MAX_HISTORY_DAYS = 5 * 366;

type Attempt = { at: number; done: Promise<number> };
const state = globalThis as unknown as { rateAttempts?: Map<string, Attempt> };
const attempts = (state.rateAttempts ??= new Map());

const shift = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

async function fetchAndStore(from: string, to: string) {
  const downloaded = await download(from, to);
  // One row per currency and day: an upsert cannot touch the same row twice.
  const rows = [...new Map(downloaded.map((r) => [`${r.currency}:${r.date}`, r])).values()];
  for (let i = 0; i < rows.length; i += 1000) {
    await db
      .insert(exchangeRates)
      .values(rows.slice(i, i + 1000))
      .onConflictDoUpdate({
        target: [exchangeRates.currency, exchangeRates.date],
        set: { perUsd: sql`excluded.per_usd`, source: sql`excluded.source` },
      });
  }
  return rows.length;
}

/** Requests arriving together share one download instead of some going without. */
function once(from: string, to: string, key: string, now: boolean) {
  const last = attempts.get(key);
  if (!now && last && Date.now() - last.at < WAIT) return last.done;
  const done = fetchAndStore(from, to);
  attempts.set(key, { at: Date.now(), done });
  return done;
}

/**
 * Downloads whatever is missing between `since` and today. Never throws: without new rates the
 * app carries on with the ones it has, and says how old they are.
 */
export async function ensureRates(since: string, today: string, { now = false } = {}) {
  if (env.RATES_FETCH === "false") return 0;
  try {
    const { rows } = await db.execute<{ first: string | null; last: string | null }>(
      sql`select min(date)::text as first, max(date)::text as last from exchange_rates`,
    );
    const { first, last } = rows[0]!;
    // A week earlier, so that a weekend or holiday still has a rate before it.
    const oldest = shift(today, -MAX_HISTORY_DAYS);
    const wantedFrom = since < oldest ? oldest : since < today ? since : today;
    const start = shift(wantedFrom, -7);
    if (!first || !last) return await once(start, today, `all:${start}`, now);
    let added = 0;
    // Only when something is older than every rate held; otherwise each day already has one.
    if (wantedFrom < first) added += await once(start, first, `before:${start}`, now);
    if (now || last < today) added += await once(shift(last, -3), today, "latest", now);
    return added;
  } catch (error) {
    console.warn("Exchange rates were not updated.", (error as Error).message);
    return 0;
  }
}
