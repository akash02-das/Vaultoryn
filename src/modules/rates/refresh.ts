import { sql } from "drizzle-orm";
import { inVault } from "@/lib/db/in-vault";
import { DomainError } from "@/lib/errors";
import { vaults } from "@/lib/db/schema";
import { todayIn } from "@/lib/dates";
import { ensureRates } from "./download";

export const unexpected = () => new DomainError("conflict", "CONFLICT", "Try again");

/** What this vault needs rates for: nothing, if all its money is in the base currency. */
function needs(userId: string) {
  return inVault(userId, unexpected, async (tx) => {
    const [vault] = await tx
      .select({ base: vaults.baseCurrency, timezone: vaults.timezone })
      .from(vaults);
    const { rows } = await tx.execute<{ since: string | null }>(sql`
      select min(date)::text as since from (
        select t.date from entries e join transactions t on t.id = e.transaction_id
        where e.currency <> ${vault!.base}
        union all
        -- A budget set before the base currency changed needs converting too.
        select month from budgets where currency <> ${vault!.base}
        union all
        -- Goals in another currency, or saving in an account of another, convert at today's rate.
        select created_at::date from goals
        where currency <> ${vault!.base} or account_currency <> currency
      ) as foreign_money`);
    return { since: rows[0]!.since, today: todayIn(vault!.timezone) };
  });
}

/** Call before reading converted figures. Downloads outside any database transaction. */
export async function refreshRates(userId: string, { now = false } = {}) {
  const { since, today } = await needs(userId);
  return ensureRates(since ?? today, today, { now: now && since !== null });
}
