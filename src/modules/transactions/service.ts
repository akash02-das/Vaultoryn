import { and, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import type { z } from "zod";
import type { Tx } from "@/lib/db";
import { inVault } from "@/lib/db/in-vault";
import { entries, splits, transactions } from "@/lib/db/schema";
import { DomainError } from "@/lib/errors";
import type { CurrencyCode } from "@/lib/money/currencies";
import { toDecimalString } from "@/lib/money/format";
import {
  assertNotFuture,
  invalid,
  keyReused,
  positive,
  recordedWith,
  today,
  usableAccount,
  usableCategory,
} from "./ledger";
import { createTransactionSchema, TRANSACTION_TYPES, updateTransactionSchema } from "./validation";

type Type = (typeof TRANSACTION_TYPES)[number];

/** Everything the user decides about a transaction, before it becomes rows. */
export type Draft = {
  type: Type;
  date: string;
  accountId: string;
  categoryId: string;
  amount: string;
  refund: boolean;
  originalAmount: string | null;
  originalCurrency: CurrencyCode | null;
  payee: string | null;
  notes: string | null;
};

const notFound = () =>
  new DomainError("not_found", "TRANSACTION_NOT_FOUND", "Transaction not found");
/**
 * Checks a draft against the vault and turns it into the values to store. `current` is what an
 * edited transaction already uses: it may keep an account or category that was archived since.
 */
export async function resolve(tx: Tx, draft: Draft, current?: Draft) {
  const account = await usableAccount(
    tx,
    "accountId",
    draft.accountId,
    draft.date,
    current?.accountId,
  );
  const category = await usableCategory(
    tx,
    "categoryId",
    draft.categoryId,
    draft.type,
    current?.categoryId,
  );

  if (draft.refund && draft.type !== "expense") {
    throw invalid("refund", "Only an expense can be refunded");
  }

  await assertNotFuture(tx, draft.date);

  const currency = account.currency;
  // Money leaves the account for an expense; income and refunds come in.
  const sign = draft.type === "income" || draft.refund ? 1n : -1n;

  const { originalAmount, originalCurrency } = draft;
  if ((originalAmount === null) !== (originalCurrency === null)) {
    throw invalid(
      originalAmount === null ? "originalAmount" : "originalCurrency",
      "Give both the original amount and its currency",
    );
  }
  if (originalCurrency === currency) {
    throw invalid("originalCurrency", "This is the account's own currency");
  }

  return {
    currency,
    amountMinor: sign * positive("amount", draft.amount, currency),
    originalCurrency,
    originalAmountMinor:
      originalAmount === null
        ? null
        : sign * positive("originalAmount", originalAmount, originalCurrency!),
    categoryId: category.id,
    kind: category.kind,
  };
}

type Filter = {
  id?: string;
  ids?: string[];
  accountId?: string;
  deleted?: boolean;
  limit?: number;
};

export async function readTransactions(tx: Tx, filter: Filter) {
  const rows = await tx
    .select({
      transaction: transactions,
      entry: entries,
      categoryId: splits.categoryId,
    })
    .from(transactions)
    .innerJoin(entries, eq(entries.transactionId, transactions.id))
    .innerJoin(splits, eq(splits.transactionId, transactions.id))
    .where(
      and(
        inArray(transactions.type, [...TRANSACTION_TYPES]),
        filter.id ? eq(transactions.id, filter.id) : undefined,
        filter.ids ? inArray(transactions.id, filter.ids) : undefined,
        filter.accountId ? eq(entries.accountId, filter.accountId) : undefined,
        filter.deleted === undefined
          ? undefined
          : filter.deleted
            ? isNotNull(transactions.deletedAt)
            : isNull(transactions.deletedAt),
      ),
    )
    .orderBy(desc(transactions.date), desc(transactions.createdAt), desc(transactions.id))
    .limit(filter.limit ?? filter.ids?.length ?? 1);

  return rows.map(({ transaction, entry, categoryId }) => {
    const type = transaction.type as Type;
    const currency = entry.currency as CurrencyCode;
    const original = entry.originalCurrency as CurrencyCode | null;
    const absolute = (minor: bigint) => (minor < 0n ? -minor : minor);
    return {
      id: transaction.id,
      type,
      date: transaction.date,
      accountId: entry.accountId,
      categoryId,
      amount: toDecimalString(absolute(entry.amountMinor), currency),
      currency,
      refund: type === "expense" && entry.amountMinor > 0n,
      originalAmount:
        original === null ? null : toDecimalString(absolute(entry.originalAmountMinor!), original),
      originalCurrency: original,
      payee: transaction.payee,
      notes: transaction.notes,
      deleted: transaction.deletedAt !== null,
      createdAt: transaction.createdAt.toISOString(),
    };
  });
}

async function readOne(tx: Tx, id: string) {
  const [found] = await readTransactions(tx, { id });
  if (!found) throw notFound();
  return found;
}

/** Locks the row so that two changes to one transaction happen one after the other. */
async function lock(tx: Tx, id: string) {
  const [row] = await tx
    .select({ id: transactions.id })
    .from(transactions)
    .where(and(eq(transactions.id, id), inArray(transactions.type, [...TRANSACTION_TYPES])))
    .for("update");
  if (!row) throw notFound();
  return readOne(tx, id);
}

export function listTransactions(userId: string, filter: Omit<Filter, "id">) {
  return inVault(userId, keyReused, (tx) =>
    readTransactions(tx, {
      ...filter,
      deleted: filter.deleted ?? false,
      limit: filter.limit ?? 50,
    }),
  );
}

export function getTransaction(userId: string, id: string) {
  return inVault(userId, keyReused, (tx) => readOne(tx, id));
}

/** Checks a draft and writes its rows, inside the caller's database transaction. */
export async function recordTransaction(
  tx: Tx,
  vaultId: string,
  draft: Draft,
  idempotencyKey?: string,
) {
  const values = await resolve(tx, draft);
  const [transaction] = await tx
    .insert(transactions)
    .values({
      vaultId,
      type: draft.type,
      date: draft.date,
      payee: draft.payee,
      notes: draft.notes,
      idempotencyKey,
    })
    .returning({ id: transactions.id });
  const link = { vaultId, transactionId: transaction!.id };
  await tx.insert(entries).values({
    ...link,
    accountId: draft.accountId,
    amountMinor: values.amountMinor,
    currency: values.currency,
    originalAmountMinor: values.originalAmountMinor,
    originalCurrency: values.originalCurrency,
  });
  await tx.insert(splits).values({
    ...link,
    categoryId: values.categoryId,
    kind: values.kind,
    amountMinor: values.amountMinor,
  });
  return transaction!.id;
}

export function createTransaction(userId: string, input: z.input<typeof createTransactionSchema>) {
  const { idempotencyKey, date, ...data } = createTransactionSchema.parse(input);
  return inVault(userId, keyReused, async (tx, { vaultId }) => {
    const draft: Draft = { ...data, date: date ?? (await today(tx)) };

    if (idempotencyKey) {
      const earlier = await recordedWith(tx, vaultId, idempotencyKey);
      if (earlier) {
        if (earlier.type !== draft.type) throw keyReused();
        const saved = await readOne(tx, earlier.id);
        const same =
          !saved.deleted &&
          saved.refund === draft.refund &&
          saved.accountId === draft.accountId &&
          saved.categoryId === draft.categoryId &&
          positive("amount", draft.amount, saved.currency) ===
            positive("amount", saved.amount, saved.currency) &&
          (date === undefined || saved.date === date);
        if (!same) throw keyReused();
        return saved;
      }
    }

    return readOne(tx, await recordTransaction(tx, vaultId, draft, idempotencyKey));
  });
}

export function updateTransaction(
  userId: string,
  id: string,
  input: z.input<typeof updateTransactionSchema>,
) {
  const changes = updateTransactionSchema.parse(input);
  return inVault(userId, keyReused, async (tx) => {
    const current = await lock(tx, id);
    if (current.deleted) throw notFound();
    const draft: Draft = {
      ...current,
      ...Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined)),
    };
    const values = await resolve(tx, draft, current);
    // 100 taka must not silently become 100 dollars.
    if (values.currency !== current.currency && changes.amount === undefined) {
      throw invalid("amount", `Enter the amount in ${values.currency}`);
    }

    await tx
      .update(transactions)
      .set({ date: draft.date, payee: draft.payee, notes: draft.notes })
      .where(eq(transactions.id, id));
    await tx
      .update(entries)
      .set({
        accountId: draft.accountId,
        amountMinor: values.amountMinor,
        currency: values.currency,
        originalAmountMinor: values.originalAmountMinor,
        originalCurrency: values.originalCurrency,
      })
      .where(eq(entries.transactionId, id));
    await tx
      .update(splits)
      .set({ categoryId: values.categoryId, kind: values.kind, amountMinor: values.amountMinor })
      .where(eq(splits.transactionId, id));
    return readOne(tx, id);
  });
}

export function deleteTransaction(userId: string, id: string) {
  return inVault(userId, keyReused, async (tx) => {
    const current = await lock(tx, id);
    if (current.deleted) return;
    await tx.update(transactions).set({ deletedAt: new Date() }).where(eq(transactions.id, id));
  });
}

export function restoreTransaction(userId: string, id: string) {
  return inVault(userId, keyReused, async (tx) => {
    const current = await lock(tx, id);
    if (!current.deleted) return current;
    // The account's opening date may have moved while this was deleted.
    await resolve(tx, current, current);
    await tx.update(transactions).set({ deletedAt: null }).where(eq(transactions.id, id));
    return readOne(tx, id);
  });
}
