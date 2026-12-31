/** Moving money between a person's own accounts. Never income or expense, except the fee. */
import { and, desc, eq, exists, inArray, isNotNull, isNull } from "drizzle-orm";
import type { z } from "zod";
import type { Tx } from "@/lib/db";
import { inVault } from "@/lib/db/in-vault";
import { accounts, entries, splits, transactions } from "@/lib/db/schema";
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
import { createTransferSchema, updateTransferSchema } from "./validation";

export type Draft = {
  date: string;
  fromAccountId: string;
  toAccountId: string;
  amount: string;
  receivedAmount: string | null;
  feeAmount: string | null;
  feeCategoryId: string | null;
  notes: string | null;
};

const notFound = () => new DomainError("not_found", "TRANSFER_NOT_FOUND", "Transfer not found");

/** Checks a draft against the vault and works out the amounts to store. */
export async function resolve(tx: Tx, draft: Draft, current?: Draft) {
  if (draft.fromAccountId === draft.toAccountId) {
    throw invalid("toAccountId", "Choose a different account");
  }
  await assertNotFuture(tx, draft.date);
  const from = await usableAccount(
    tx,
    "fromAccountId",
    draft.fromAccountId,
    draft.date,
    current?.fromAccountId,
  );
  const to = await usableAccount(
    tx,
    "toAccountId",
    draft.toAccountId,
    draft.date,
    current?.toAccountId,
  );

  const sent = positive("amount", draft.amount, from.currency);
  const given =
    draft.receivedAmount === null
      ? null
      : positive("receivedAmount", draft.receivedAmount, to.currency);
  const sameCurrency = from.currency === to.currency;
  if (sameCurrency && given !== null && given !== sent) {
    throw invalid("receivedAmount", "In one currency, what arrives equals what was sent");
  }
  if (!sameCurrency && given === null) {
    throw invalid("receivedAmount", `Enter the amount that arrived in ${to.currency}`);
  }

  const { feeAmount, feeCategoryId } = draft;
  if ((feeAmount === null) !== (feeCategoryId === null)) {
    throw invalid(
      feeAmount === null ? "feeAmount" : "feeCategoryId",
      "Give both the fee and its category",
    );
  }
  let fee: { amountMinor: bigint; categoryId: string } | undefined;
  if (feeAmount !== null && feeCategoryId !== null) {
    await usableCategory(tx, "feeCategoryId", feeCategoryId, "expense", current?.feeCategoryId);
    fee = {
      amountMinor: positive("feeAmount", feeAmount, from.currency),
      categoryId: feeCategoryId,
    };
  }

  return { from, to, sent, received: given ?? sent, fee };
}

/** Writes the entries and the fee split of a transfer that has none yet. */
async function writeLines(
  tx: Tx,
  link: { vaultId: string; transactionId: string },
  { from, to, sent, received, fee }: Awaited<ReturnType<typeof resolve>>,
) {
  const leg = { ...link, role: "transfer" as const };
  await tx.insert(entries).values([
    { ...leg, accountId: from.id, currency: from.currency, amountMinor: -sent },
    { ...leg, accountId: to.id, currency: to.currency, amountMinor: received },
  ]);
  if (!fee) return;
  await tx.insert(entries).values({
    ...link,
    role: "fee",
    accountId: from.id,
    currency: from.currency,
    amountMinor: -fee.amountMinor,
  });
  await tx.insert(splits).values({
    ...link,
    categoryId: fee.categoryId,
    kind: "expense",
    amountMinor: -fee.amountMinor,
  });
}

type Filter = {
  id?: string;
  ids?: string[];
  accountId?: string;
  deleted?: boolean;
  limit?: number;
};

export async function readTransfers(tx: Tx, filter: Filter) {
  const rows = await tx
    .select()
    .from(transactions)
    .where(
      and(
        eq(transactions.type, "transfer"),
        filter.id ? eq(transactions.id, filter.id) : undefined,
        filter.ids ? inArray(transactions.id, filter.ids) : undefined,
        filter.accountId
          ? exists(
              tx
                .select({ id: entries.id })
                .from(entries)
                .where(
                  and(
                    eq(entries.transactionId, transactions.id),
                    eq(entries.accountId, filter.accountId),
                  ),
                ),
            )
          : undefined,
        filter.deleted === undefined
          ? undefined
          : filter.deleted
            ? isNotNull(transactions.deletedAt)
            : isNull(transactions.deletedAt),
      ),
    )
    .orderBy(desc(transactions.date), desc(transactions.createdAt), desc(transactions.id))
    .limit(filter.limit ?? filter.ids?.length ?? 1);
  if (rows.length === 0) return [];

  const ids = rows.map((row) => row.id);
  const lines = await tx.select().from(entries).where(inArray(entries.transactionId, ids));
  const fees = await tx.select().from(splits).where(inArray(splits.transactionId, ids));

  return rows.map((row) => {
    const own = lines.filter((line) => line.transactionId === row.id);
    const from = own.find((line) => line.role === "transfer" && line.amountMinor < 0n)!;
    const to = own.find((line) => line.role === "transfer" && line.amountMinor > 0n)!;
    const fee = fees.find((split) => split.transactionId === row.id);
    const currency = from.currency as CurrencyCode;
    const receivedCurrency = to.currency as CurrencyCode;
    return {
      id: row.id,
      date: row.date,
      fromAccountId: from.accountId,
      toAccountId: to.accountId,
      amount: toDecimalString(-from.amountMinor, currency),
      currency,
      receivedAmount: toDecimalString(to.amountMinor, receivedCurrency),
      receivedCurrency,
      feeAmount: fee ? toDecimalString(-fee.amountMinor, currency) : null,
      feeCategoryId: fee?.categoryId ?? null,
      notes: row.notes,
      deleted: row.deletedAt !== null,
      createdAt: row.createdAt.toISOString(),
    };
  });
}

async function readOne(tx: Tx, id: string) {
  const [found] = await readTransfers(tx, { id });
  if (!found) throw notFound();
  return found;
}

/** Locks the row so that two changes to one transfer happen one after the other. */
async function lock(tx: Tx, id: string) {
  const [row] = await tx
    .select({ id: transactions.id })
    .from(transactions)
    .where(and(eq(transactions.id, id), eq(transactions.type, "transfer")))
    .for("update");
  if (!row) throw notFound();
  return readOne(tx, id);
}

export function listTransfers(userId: string, filter: Omit<Filter, "id">) {
  return inVault(userId, keyReused, (tx) =>
    readTransfers(tx, { ...filter, deleted: filter.deleted ?? false, limit: filter.limit ?? 50 }),
  );
}

export function getTransfer(userId: string, id: string) {
  return inVault(userId, keyReused, (tx) => readOne(tx, id));
}

/** Checks a draft and writes its rows, inside the caller's database transaction. */
export async function recordTransfer(
  tx: Tx,
  vaultId: string,
  draft: Draft,
  idempotencyKey?: string,
) {
  const values = await resolve(tx, draft);
  const [row] = await tx
    .insert(transactions)
    .values({ vaultId, type: "transfer", date: draft.date, notes: draft.notes, idempotencyKey })
    .returning({ id: transactions.id });
  await writeLines(tx, { vaultId, transactionId: row!.id }, values);
  return row!.id;
}

export function createTransfer(userId: string, input: z.input<typeof createTransferSchema>) {
  const { idempotencyKey, date, ...data } = createTransferSchema.parse(input);
  return inVault(userId, keyReused, async (tx, { vaultId }) => {
    const draft: Draft = { ...data, date: date ?? (await today(tx)) };
    const earlier = idempotencyKey ? await recordedWith(tx, vaultId, idempotencyKey) : undefined;
    if (earlier && earlier.type !== "transfer") throw keyReused();

    if (earlier) {
      const saved = await readOne(tx, earlier.id);
      const amount = (text: string | null, currency: CurrencyCode) =>
        text === null ? null : positive("amount", text, currency);
      const same =
        !saved.deleted &&
        saved.fromAccountId === draft.fromAccountId &&
        saved.toAccountId === draft.toAccountId &&
        amount(draft.amount, saved.currency) === amount(saved.amount, saved.currency) &&
        (draft.receivedAmount === null ||
          amount(draft.receivedAmount, saved.receivedCurrency) ===
            amount(saved.receivedAmount, saved.receivedCurrency)) &&
        amount(draft.feeAmount, saved.currency) === amount(saved.feeAmount, saved.currency) &&
        saved.feeCategoryId === draft.feeCategoryId &&
        (date === undefined || saved.date === date);
      if (!same) throw keyReused();
      return saved;
    }

    return readOne(tx, await recordTransfer(tx, vaultId, draft, idempotencyKey));
  });
}

export function updateTransfer(
  userId: string,
  id: string,
  input: z.input<typeof updateTransferSchema>,
) {
  const changes = updateTransferSchema.parse(input);
  return inVault(userId, keyReused, async (tx, { vaultId }) => {
    const current = await lock(tx, id);
    if (current.deleted) throw notFound();
    const draft: Draft = {
      ...current,
      receivedAmount: null,
      ...Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined)),
    };
    // The arrived amount stays only while the same two currencies are involved. Within one
    // currency it follows what was sent; between new ones it has to be given again.
    if (changes.receivedAmount === undefined && current.currency !== current.receivedCurrency) {
      const rows = await tx
        .select({ id: accounts.id, currency: accounts.currency })
        .from(accounts)
        .where(inArray(accounts.id, [draft.fromAccountId, draft.toAccountId]));
      const currencyOf = (id: string) => rows.find((row) => row.id === id)?.currency;
      if (
        currencyOf(draft.fromAccountId) === current.currency &&
        currencyOf(draft.toAccountId) === current.receivedCurrency
      ) {
        draft.receivedAmount = current.receivedAmount;
      }
    }
    // Removing the fee removes its category with it.
    if (changes.feeAmount === null) draft.feeCategoryId = changes.feeCategoryId ?? null;

    const values = await resolve(tx, draft, current);
    // 100 taka must not silently become 100 dollars.
    if (values.from.currency !== current.currency) {
      if (changes.amount === undefined) {
        throw invalid("amount", `Enter the amount in ${values.from.currency}`);
      }
      if (draft.feeAmount !== null && changes.feeAmount === undefined) {
        throw invalid("feeAmount", `Enter the fee in ${values.from.currency}`);
      }
    }

    await tx
      .update(transactions)
      .set({ date: draft.date, notes: draft.notes, updatedAt: new Date() })
      .where(eq(transactions.id, id));
    // A fee can appear or disappear, so the lines are written again.
    await tx.delete(splits).where(eq(splits.transactionId, id));
    await tx.delete(entries).where(eq(entries.transactionId, id));
    await writeLines(tx, { vaultId, transactionId: id }, values);
    return readOne(tx, id);
  });
}

export function deleteTransfer(userId: string, id: string) {
  return inVault(userId, keyReused, async (tx) => {
    const current = await lock(tx, id);
    if (current.deleted) return;
    await tx.update(transactions).set({ deletedAt: new Date() }).where(eq(transactions.id, id));
  });
}

export function restoreTransfer(userId: string, id: string) {
  return inVault(userId, keyReused, async (tx) => {
    const current = await lock(tx, id);
    if (!current.deleted) return current;
    // An opening date may have moved while this was deleted.
    await resolve(tx, current, current);
    await tx.update(transactions).set({ deletedAt: null }).where(eq(transactions.id, id));
    return readOne(tx, id);
  });
}
