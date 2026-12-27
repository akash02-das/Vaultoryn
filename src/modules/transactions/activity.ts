/** Income, expenses and transfers as one searchable list, and changes to many at once. */
import {
  and,
  asc,
  desc,
  eq,
  exists,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lte,
  or,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { z } from "zod";
import { inVault } from "@/lib/db/in-vault";
import { accounts, categories, entries, splits, transactions } from "@/lib/db/schema";
import { DomainError } from "@/lib/errors";
import { invalid, keyReused, positive, usableCategory } from "./ledger";
import { readTransactions } from "./service";
import { readTransfers } from "./transfers";
import { ACTIVITY_TYPES, activityQuerySchema, bulkCategorySchema } from "./validation";

/** Makes what the user typed match literally: % and _ are not wildcards to them. */
const containing = (text: string) => `%${text.replace(/[\\%_]/g, "\\$&")}%`;

export function listActivity(userId: string, input: z.input<typeof activityQuerySchema>) {
  const query = activityQuerySchema.parse(input);
  const { page, pageSize, currency, sort } = query;

  for (const [field, used] of [
    ["minAmount", query.minAmount],
    ["maxAmount", query.maxAmount],
    ["sort", sort === "amount" || undefined],
  ] as const) {
    // 100 taka and 100 dollars cannot be compared.
    if (used !== undefined && !currency)
      throw invalid(field, "Choose a currency to compare amounts");
  }
  const min = query.minAmount ? positive("minAmount", query.minAmount, currency!) : undefined;
  const max = query.maxAmount ? positive("maxAmount", query.maxAmount, currency!) : undefined;
  if (query.from && query.to && query.from > query.to) {
    throw invalid("to", "The end date is before the start date");
  }

  return inVault(userId, keyReused, async (tx) => {
    // The one entry that stands for the whole item: the payment, or what a transfer sent.
    const primary = alias(entries, "primary_entry");
    const size = sql<bigint>`abs(${primary.amountMinor})`;
    const isPrimary = and(
      eq(primary.transactionId, transactions.id),
      or(
        eq(primary.role, "main"),
        and(eq(primary.role, "transfer"), sql`${primary.amountMinor} < 0`),
      ),
    );

    let categoryIds: string[] | undefined;
    if (query.categoryId) {
      const rows = await tx
        .select({ id: categories.id })
        .from(categories)
        .where(or(eq(categories.id, query.categoryId), eq(categories.parentId, query.categoryId)));
      categoryIds = rows.map((row) => row.id);
    }

    const pattern = query.q ? containing(query.q) : undefined;
    const matchesText = pattern
      ? or(
          ilike(transactions.payee, pattern),
          ilike(transactions.notes, pattern),
          exists(
            tx
              .select({ id: splits.id })
              .from(splits)
              .innerJoin(categories, eq(categories.id, splits.categoryId))
              .where(
                and(eq(splits.transactionId, transactions.id), ilike(categories.name, pattern)),
              ),
          ),
          exists(
            tx
              .select({ id: entries.id })
              .from(entries)
              .innerJoin(accounts, eq(accounts.id, entries.accountId))
              .where(
                and(eq(entries.transactionId, transactions.id), ilike(accounts.name, pattern)),
              ),
          ),
        )
      : undefined;

    const where = and(
      // Opening balances and adjustments are not part of the list.
      inArray(transactions.type, query.type ? [query.type] : [...ACTIVITY_TYPES]),
      query.deleted === "true" ? isNotNull(transactions.deletedAt) : isNull(transactions.deletedAt),
      query.from ? gte(transactions.date, query.from) : undefined,
      query.to ? lte(transactions.date, query.to) : undefined,
      currency ? eq(primary.currency, currency) : undefined,
      min === undefined ? undefined : sql`${size} >= ${min.toString()}`,
      max === undefined ? undefined : sql`${size} <= ${max.toString()}`,
      query.accountId
        ? exists(
            tx
              .select({ id: entries.id })
              .from(entries)
              .where(
                and(
                  eq(entries.transactionId, transactions.id),
                  eq(entries.accountId, query.accountId),
                ),
              ),
          )
        : undefined,
      categoryIds
        ? exists(
            tx
              .select({ id: splits.id })
              .from(splits)
              .where(
                and(
                  eq(splits.transactionId, transactions.id),
                  inArray(splits.categoryId, categoryIds),
                ),
              ),
          )
        : undefined,
      matchesText,
    );

    const [count] = await tx
      .select({ total: sql<number>`count(*)::int` })
      .from(transactions)
      .innerJoin(primary, isPrimary)
      .where(where);

    const by = query.order === "asc" ? asc : desc;
    const rows = await tx
      .select({ id: transactions.id, type: transactions.type })
      .from(transactions)
      .innerJoin(primary, isPrimary)
      .where(where)
      // The ID makes the order total, so no item is skipped or repeated between pages.
      .orderBy(
        ...(sort === "amount" ? [by(size)] : []),
        by(transactions.date),
        by(transactions.createdAt),
        by(transactions.id),
      )
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    const idsOf = (transfer: boolean) =>
      rows.filter((row) => (row.type === "transfer") === transfer).map((row) => row.id);
    const plain = idsOf(false);
    const moved = idsOf(true);
    const found = new Map(
      [
        ...(plain.length ? await readTransactions(tx, { ids: plain }) : []),
        ...(moved.length
          ? (await readTransfers(tx, { ids: moved })).map((t) => ({
              ...t,
              type: "transfer" as const,
            }))
          : []),
      ].map((item) => [item.id, item]),
    );

    return {
      items: rows.map((row) => found.get(row.id)!),
      page,
      pageSize,
      total: count!.total,
    };
  });
}

/** All or nothing: one item that cannot take the category leaves every one as it was. */
export function changeCategory(userId: string, input: z.input<typeof bulkCategorySchema>) {
  const data = bulkCategorySchema.parse(input);
  const ids = [...new Set(data.ids)];
  return inVault(userId, keyReused, async (tx) => {
    const rows = await tx
      .select({ type: transactions.type })
      .from(transactions)
      .where(and(inArray(transactions.id, ids), isNull(transactions.deletedAt)))
      // A fixed order, so that two bulk changes cannot each wait for the other.
      .orderBy(asc(transactions.id))
      .for("update");
    if (rows.length !== ids.length) {
      throw new DomainError("not_found", "TRANSACTION_NOT_FOUND", "Transaction not found");
    }
    const kind = rows[0]!.type;
    if ((kind !== "income" && kind !== "expense") || rows.some((row) => row.type !== kind)) {
      throw invalid("ids", "Choose only expenses, or only income");
    }
    await usableCategory(tx, "categoryId", data.categoryId, kind);
    await tx
      .update(splits)
      .set({ categoryId: data.categoryId, updatedAt: new Date() })
      .where(inArray(splits.transactionId, ids));
    return { updated: ids.length };
  });
}

/**
 * Payees used before, most recent first, with what was chosen for each last time, so that a
 * repeat purchase needs only an amount.
 */
export function suggestPayees(userId: string, type: "expense" | "income", limit: number) {
  return inVault(userId, keyReused, async (tx) => {
    const latest = tx
      .selectDistinctOn([sql`lower(${transactions.payee})`], {
        payee: transactions.payee,
        date: transactions.date,
        createdAt: transactions.createdAt,
        categoryId: splits.categoryId,
        accountId: entries.accountId,
        categoryArchived: sql<boolean>`${categories.archivedAt} is not null`.as(
          "category_archived",
        ),
        accountArchived: sql<boolean>`${accounts.archivedAt} is not null`.as("account_archived"),
      })
      .from(transactions)
      .innerJoin(splits, eq(splits.transactionId, transactions.id))
      .innerJoin(entries, eq(entries.transactionId, transactions.id))
      .innerJoin(categories, eq(categories.id, splits.categoryId))
      .innerJoin(accounts, eq(accounts.id, entries.accountId))
      .where(
        and(
          eq(transactions.type, type),
          isNull(transactions.deletedAt),
          isNotNull(transactions.payee),
        ),
      )
      .orderBy(
        sql`lower(${transactions.payee})`,
        desc(transactions.date),
        desc(transactions.createdAt),
      )
      .as("latest");

    const rows = await tx
      .select()
      .from(latest)
      .orderBy(desc(latest.date), desc(latest.createdAt))
      .limit(limit);
    return rows.map((row) => ({
      payee: row.payee!,
      categoryId: row.categoryArchived ? null : row.categoryId,
      accountId: row.accountArchived ? null : row.accountId,
    }));
  });
}
