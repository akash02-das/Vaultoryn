import { asc, desc, eq } from "drizzle-orm";
import type { z } from "zod";
import { inVault } from "@/lib/db/in-vault";
import { rateOverrides, vaults } from "@/lib/db/schema";
import { todayIn } from "@/lib/dates";
import { DomainError } from "@/lib/errors";
import { rateText, scaleRate } from "@/lib/money/convert";
import { CURRENCY_CODES, type CurrencyCode } from "@/lib/money/currencies";
import { isStale, loadRates } from "./book";
import { ensureRates } from "./download";
import { unexpected } from "./refresh";
import { setRateSchema } from "./validation";

async function settings(tx: Parameters<Parameters<typeof inVault>[2]>[0]) {
  const [vault] = await tx
    .select({ base: vaults.baseCurrency, timezone: vaults.timezone })
    .from(vaults);
  return { base: vault!.base as CurrencyCode, today: todayIn(vault!.timezone) };
}

/** Every currency against the base, on a date. */
export async function listRates(userId: string, date?: string) {
  const { today } = await inVault(userId, unexpected, settings);
  await ensureRates(date ?? today, today);
  return inVault(userId, unexpected, async (tx) => {
    const { base } = await settings(tx);
    const asOf = date ?? today;
    const others = CURRENCY_CODES.filter((code) => code !== base);
    const book = await loadRates(tx, base, others, asOf);
    return {
      baseCurrency: base,
      date: asOf,
      rates: others.map((currency) => {
        const found = book.on(currency, asOf);
        return {
          currency,
          rate: found ? rateText(found) : null,
          rateDate: found?.date ?? null,
          source: found?.source ?? null,
          stale: found ? isStale(found, asOf) : false,
        };
      }),
    };
  });
}

const present = (row: typeof rateOverrides.$inferSelect) => ({
  id: row.id,
  currency: row.currency as CurrencyCode,
  baseCurrency: row.quote as CurrencyCode,
  rate: rateText({ num: scaleRate(row.rate), den: scaleRate("1") }),
  date: row.date,
});

export function listOwnRates(userId: string) {
  return inVault(userId, unexpected, async (tx) => {
    const rows = await tx
      .select()
      .from(rateOverrides)
      .orderBy(asc(rateOverrides.currency), desc(rateOverrides.date));
    return rows.map(present);
  });
}

/** Sets the person's own rate for a day, replacing one already set for that day. */
export function setOwnRate(userId: string, input: z.input<typeof setRateSchema>) {
  const data = setRateSchema.parse(input);
  return inVault(userId, unexpected, async (tx, { vaultId }) => {
    const { base, today } = await settings(tx);
    const invalid = (field: string, message: string) =>
      new DomainError("invalid", "VALIDATION_FAILED", "Check the highlighted fields", {
        [field]: message,
      });
    if (data.currency === base) throw invalid("currency", "This is your base currency");
    const date = data.date ?? today;
    if (date > today) throw invalid("date", "The date cannot be in the future");

    const [row] = await tx
      .insert(rateOverrides)
      .values({ vaultId, currency: data.currency, quote: base, date, rate: data.rate })
      .onConflictDoUpdate({
        target: [
          rateOverrides.vaultId,
          rateOverrides.currency,
          rateOverrides.quote,
          rateOverrides.date,
        ],
        set: { rate: data.rate, updatedAt: new Date() },
      })
      .returning();
    return present(row!);
  });
}

export function removeOwnRate(userId: string, id: string) {
  return inVault(userId, unexpected, async (tx) => {
    const removed = await tx.delete(rateOverrides).where(eq(rateOverrides.id, id)).returning();
    if (!removed.length) {
      throw new DomainError("not_found", "RATE_NOT_FOUND", "Rate not found");
    }
  });
}
