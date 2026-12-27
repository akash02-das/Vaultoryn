/** Rules shared by everything that writes to the ledger. */
import { and, eq, sql } from "drizzle-orm";
import type { Tx } from "@/lib/db";
import { accounts, categories, entries, transactions, vaults } from "@/lib/db/schema";
import { todayIn } from "@/lib/dates";
import { DomainError } from "@/lib/errors";
import type { CurrencyCode } from "@/lib/money/currencies";
import { parseAmount } from "@/lib/money/parse";
import type { CategoryKind } from "@/modules/categories/types";

export const invalid = (field: string, message: string) =>
  new DomainError("invalid", "VALIDATION_FAILED", "Check the highlighted fields", {
    [field]: message,
  });

export const keyReused = () =>
  new DomainError("conflict", "IDEMPOTENCY_KEY_REUSED", "This key already recorded something else");

export function positive(field: string, text: string, currency: CurrencyCode) {
  const result = parseAmount(text, currency);
  if (!result.ok) throw invalid(field, result.error);
  if (result.minor <= 0n) throw invalid(field, "Enter an amount above zero");
  return result.minor;
}

export async function today(tx: Tx) {
  const [vault] = await tx.select({ timezone: vaults.timezone }).from(vaults);
  return todayIn(vault!.timezone);
}

export async function assertNotFuture(tx: Tx, date: string) {
  if (date > (await today(tx))) throw invalid("date", "The date cannot be in the future");
}

/**
 * An account money may move through on a date. `keptId` is the account an edited transaction
 * already uses, which stays usable if it was archived since.
 */
export async function usableAccount(
  tx: Tx,
  field: string,
  id: string,
  date: string,
  keptId?: string,
) {
  const [account] = await tx
    .select()
    .from(accounts)
    .where(eq(accounts.id, id))
    // Holds off a change to the opening date until this transaction is saved.
    .for("share");
  // Another vault's row is invisible here, so it reads the same as a missing one.
  if (!account) throw invalid(field, "That account does not exist");
  if (account.archivedAt && id !== keptId) throw invalid(field, "That account is archived");

  const [opening] = await tx
    .select({ date: transactions.date })
    .from(entries)
    .innerJoin(transactions, eq(transactions.id, entries.transactionId))
    .where(and(eq(entries.accountId, id), eq(transactions.type, "opening")));
  if (opening && date < opening.date) {
    throw invalid(
      "date",
      `The balance of ${account.name} starts on ${opening.date}. Choose a later date, or move that date back.`,
    );
  }
  return { ...account, currency: account.currency as CurrencyCode };
}

export async function usableCategory(
  tx: Tx,
  field: string,
  id: string,
  kind: CategoryKind,
  keptId?: string | null,
) {
  const [category] = await tx.select().from(categories).where(eq(categories.id, id));
  if (!category) throw invalid(field, "That category does not exist");
  if (category.kind !== kind) throw invalid(field, `Choose an ${kind} category`);
  if (category.archivedAt && id !== keptId) throw invalid(field, "That category is archived");
  return category;
}

/**
 * The transaction an idempotency key already recorded, if any. A retry that arrives while the
 * first request is still running waits here for it.
 */
export async function recordedWith(tx: Tx, vaultId: string, key: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`${vaultId}:${key}`}, 0))`);
  const [earlier] = await tx
    .select({ id: transactions.id, type: transactions.type })
    .from(transactions)
    .where(eq(transactions.idempotencyKey, key));
  return earlier;
}
