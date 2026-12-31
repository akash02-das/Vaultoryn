import { and, asc, eq, isNull, lt, ne, or, sql } from "drizzle-orm";
import type { z } from "zod";
import type { Tx } from "@/lib/db";
import { accounts, entries, goals, recurringRules, transactions, vaults } from "@/lib/db/schema";
import { inVault as runInVault } from "@/lib/db/in-vault";
import type { VaultContext } from "@/lib/db/tenant";
import { todayIn } from "@/lib/dates";
import { DomainError } from "@/lib/errors";
import type { CurrencyCode } from "@/lib/money/currencies";
import { toDecimalString } from "@/lib/money/format";
import { convert, rateText } from "@/lib/money/convert";
import { parseAmount } from "@/lib/money/parse";
import { purgeDeleted } from "@/modules/transactions/purge";
import { isStale, loadRates } from "@/modules/rates/book";
import { refreshRates } from "@/modules/rates/refresh";
import { createAccountSchema, updateAccountSchema } from "./validation";

const accountNotFound = () =>
  new DomainError("not_found", "ACCOUNT_NOT_FOUND", "Account not found");

const nameTaken = () =>
  new DomainError("conflict", "ACCOUNT_NAME_TAKEN", "You already use this name", {
    name: "You already have an account with this name",
  });

const inVault = <T>(userId: string, work: (tx: Tx, context: VaultContext) => Promise<T>) =>
  runInVault(userId, nameTaken, work);

async function vaultSettings(tx: Tx, vaultId: string) {
  const [vault] = await tx
    .select({ baseCurrency: vaults.baseCurrency, timezone: vaults.timezone })
    .from(vaults)
    .where(eq(vaults.id, vaultId));
  return { baseCurrency: vault!.baseCurrency as CurrencyCode, timezone: vault!.timezone };
}

function amountIn(currency: CurrencyCode, text: string) {
  const result = parseAmount(text, currency);
  if (!result.ok) {
    throw new DomainError("invalid", "VALIDATION_FAILED", "Check the highlighted fields", {
      openingBalance: result.error,
    });
  }
  return result.minor;
}

async function assertNotFuture(tx: Tx, vaultId: string, date: string) {
  const { timezone } = await vaultSettings(tx, vaultId);
  if (date > todayIn(timezone)) {
    throw new DomainError("invalid", "VALIDATION_FAILED", "Check the highlighted fields", {
      openingDate: "The date cannot be in the future",
    });
  }
}

/** An opening balance already contains everything that happened before its date. */
async function assertNothingBefore(tx: Tx, accountId: string, date: string) {
  const [earlier] = await tx
    .select({ date: transactions.date })
    .from(entries)
    .innerJoin(transactions, eq(transactions.id, entries.transactionId))
    .where(
      and(
        eq(entries.accountId, accountId),
        ne(transactions.type, "opening"),
        isNull(transactions.deletedAt),
        lt(transactions.date, date),
      ),
    )
    .limit(1);
  if (earlier) {
    throw new DomainError("invalid", "VALIDATION_FAILED", "Check the highlighted fields", {
      openingDate: "This account has transactions before that date",
    });
  }
}

/** Accounts with balance and opening entry, computed in one query. */
async function readAccounts(tx: Tx, filter: { id?: string; includeArchived?: boolean }) {
  const rows = await tx
    .select({
      id: accounts.id,
      name: accounts.name,
      type: accounts.type,
      currency: accounts.currency,
      includeInNetWorth: accounts.includeInNetWorth,
      archivedAt: accounts.archivedAt,
      // Sums are read as text: they can exceed what a JavaScript number holds exactly.
      balance: sql<string>`coalesce(sum(${entries.amountMinor}) filter (where ${transactions.deletedAt} is null), 0)::text`,
      opening: sql<string>`coalesce(sum(${entries.amountMinor}) filter (where ${transactions.type} = 'opening'), 0)::text`,
      openingDate: sql<string>`(min(${transactions.date}) filter (where ${transactions.type} = 'opening'))::text`,
    })
    .from(accounts)
    .leftJoin(entries, eq(entries.accountId, accounts.id))
    .leftJoin(transactions, eq(transactions.id, entries.transactionId))
    .where(
      and(
        filter.id ? eq(accounts.id, filter.id) : undefined,
        filter.includeArchived ? undefined : isNull(accounts.archivedAt),
      ),
    )
    .groupBy(accounts.id)
    .orderBy(asc(accounts.createdAt), asc(accounts.id));

  return rows.map(({ archivedAt, opening, balance, currency, ...row }) => {
    const code = currency as CurrencyCode;
    return {
      ...row,
      currency: code,
      archived: archivedAt !== null,
      balance: toDecimalString(BigInt(balance), code),
      openingBalance: toDecimalString(BigInt(opening), code),
    };
  });
}

async function readOne(tx: Tx, id: string) {
  const [account] = await readAccounts(tx, { id, includeArchived: true });
  if (!account) throw accountNotFound();
  return account;
}

/** Locks the row so that concurrent changes to one account happen one after another. */
async function lock(tx: Tx, id: string) {
  const [row] = await tx.select().from(accounts).where(eq(accounts.id, id)).for("update");
  if (!row) throw accountNotFound();
  return row;
}

const openingTransaction = (tx: Tx, accountId: string) =>
  tx
    .select({ id: transactions.id })
    .from(entries)
    .innerJoin(transactions, eq(transactions.id, entries.transactionId))
    .where(and(eq(entries.accountId, accountId), eq(transactions.type, "opening")));

export function listAccounts(userId: string, options: { includeArchived?: boolean } = {}) {
  return inVault(userId, (tx) => readAccounts(tx, options));
}

export function getAccount(userId: string, id: string) {
  return inVault(userId, (tx) => readOne(tx, id));
}

export function createAccount(userId: string, input: z.input<typeof createAccountSchema>) {
  const data = createAccountSchema.parse(input);
  return inVault(userId, async (tx, { vaultId }) => {
    const amountMinor = amountIn(data.currency, data.openingBalance);
    const { timezone } = await vaultSettings(tx, vaultId);
    const date = data.openingDate ?? todayIn(timezone);
    await assertNotFuture(tx, vaultId, date);

    const [account] = await tx
      .insert(accounts)
      .values({
        vaultId,
        name: data.name,
        type: data.type,
        currency: data.currency,
        includeInNetWorth: data.includeInNetWorth,
      })
      .returning({ id: accounts.id });
    const [transaction] = await tx
      .insert(transactions)
      .values({ vaultId, type: "opening", date })
      .returning({ id: transactions.id });
    await tx.insert(entries).values({
      vaultId,
      transactionId: transaction!.id,
      accountId: account!.id,
      amountMinor,
      currency: data.currency,
    });
    return readOne(tx, account!.id);
  });
}

export function updateAccount(
  userId: string,
  id: string,
  input: z.input<typeof updateAccountSchema>,
) {
  const { openingBalance, openingDate, ...changes } = updateAccountSchema.parse(input);
  return inVault(userId, async (tx, { vaultId }) => {
    const account = await lock(tx, id);
    if (Object.values(changes).some((value) => value !== undefined)) {
      await tx.update(accounts).set(changes).where(eq(accounts.id, id));
    }
    const [opening] = await openingTransaction(tx, id);
    if (openingDate !== undefined) {
      await assertNotFuture(tx, vaultId, openingDate);
      await assertNothingBefore(tx, id, openingDate);
      await tx
        .update(transactions)
        .set({ date: openingDate })
        .where(eq(transactions.id, opening!.id));
    }
    if (openingBalance !== undefined) {
      await tx
        .update(entries)
        .set({ amountMinor: amountIn(account.currency as CurrencyCode, openingBalance) })
        .where(and(eq(entries.transactionId, opening!.id), eq(entries.accountId, id)));
    }
    return readOne(tx, id);
  });
}

export function setArchived(userId: string, id: string, archived: boolean) {
  return inVault(userId, async (tx) => {
    const account = await lock(tx, id);
    // Archiving twice keeps the original time.
    if (archived !== (account.archivedAt !== null)) {
      await tx
        .update(accounts)
        .set({ archivedAt: archived ? new Date() : null })
        .where(eq(accounts.id, id));
    }
    return readOne(tx, id);
  });
}

export function deleteAccount(userId: string, id: string) {
  return inVault(userId, async (tx) => {
    await lock(tx, id);
    const [used] = await tx
      .select({ id: entries.id })
      .from(entries)
      .innerJoin(transactions, eq(transactions.id, entries.transactionId))
      .where(
        and(
          eq(entries.accountId, id),
          ne(transactions.type, "opening"),
          isNull(transactions.deletedAt),
        ),
      )
      .limit(1);
    if (used) {
      throw new DomainError(
        "conflict",
        "ACCOUNT_IN_USE",
        "This account has transactions. Archive it instead.",
      );
    }
    const [scheduled] = await tx
      .select({ id: recurringRules.id })
      .from(recurringRules)
      .where(or(eq(recurringRules.accountId, id), eq(recurringRules.toAccountId, id)))
      .limit(1);
    if (scheduled) {
      throw new DomainError(
        "conflict",
        "ACCOUNT_IN_USE",
        "A recurring rule uses this account. Delete the rule or archive the account.",
      );
    }
    const [saving] = await tx
      .select({ id: goals.id })
      .from(goals)
      .where(eq(goals.accountId, id))
      .limit(1);
    if (saving) {
      throw new DomainError(
        "conflict",
        "ACCOUNT_IN_USE",
        "A savings goal uses this account. Unlink it from the goal or archive the account.",
      );
    }
    await purgeDeleted(tx, { accountId: id });
    for (const opening of await openingTransaction(tx, id)) {
      await tx.delete(transactions).where(eq(transactions.id, opening.id));
    }
    await tx.delete(accounts).where(eq(accounts.id, id));
  });
}

export async function summarizeAccounts(userId: string) {
  await refreshRates(userId);
  return inVault(userId, async (tx, { vaultId }) => {
    const { baseCurrency, timezone } = await vaultSettings(tx, vaultId);
    const today = todayIn(timezone);
    const counted = (await readAccounts(tx, {})).filter((a) => a.includeInNetWorth);
    const rates = await loadRates(
      tx,
      baseCurrency,
      counted.map((a) => a.currency),
      today,
    );
    const text = (minor: bigint) => toDecimalString(minor, baseCurrency);

    let assets = 0n;
    let liabilities = 0n;
    const others = new Map<CurrencyCode, bigint>();
    const converted = [];
    for (const { id, currency, balance } of counted) {
      // The decimal string has a fixed number of places, so removing the point gives minor units.
      const minor = BigInt(balance.replace(".", ""));
      const rate = rates.on(currency, today);
      // Nothing to convert is nothing to miss.
      if (!rate && minor !== 0n) {
        others.set(currency, (others.get(currency) ?? 0n) + minor);
        continue;
      }
      const inBase = rate ? convert(minor, currency, baseCurrency, rate) : 0n;
      if (inBase >= 0n) assets += inBase;
      else liabilities += inBase;
      if (currency !== baseCurrency && rate) {
        converted.push({
          accountId: id,
          currency,
          balance,
          balanceInBase: text(inBase),
          rate: rateText(rate),
          rateDate: rate.date,
          source: rate.source,
          stale: isStale(rate, today),
        });
      }
    }
    return {
      baseCurrency,
      netWorth: text(assets + liabilities),
      assets: text(assets),
      liabilities: text(liabilities),
      /** False when money is left out for want of a rate. */
      complete: others.size === 0,
      converted,
      otherCurrencies: [...others].map(([currency, minor]) => ({
        currency,
        balance: toDecimalString(minor, currency),
      })),
    };
  });
}
