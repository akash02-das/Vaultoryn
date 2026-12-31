import { and, asc, eq, isNull, sql } from "drizzle-orm";
import type { z } from "zod";
import type { Tx } from "@/lib/db";
import { inVault } from "@/lib/db/in-vault";
import { categories, recurringRules, splits, transactions } from "@/lib/db/schema";
import type { VaultContext } from "@/lib/db/tenant";
import { DomainError } from "@/lib/errors";
import { purgeDeleted } from "@/modules/transactions/purge";
import { DEFAULT_CATEGORIES } from "./defaults";
import type { CategoryKind } from "./types";
import { createCategorySchema, orderCategoriesSchema, updateCategorySchema } from "./validation";

type Row = typeof categories.$inferSelect;

const notFound = () => new DomainError("not_found", "CATEGORY_NOT_FOUND", "Category not found");

const nameTaken = () =>
  new DomainError("conflict", "CATEGORY_NAME_TAKEN", "You already use this name", {
    name: "A category beside it already has this name",
  });

const invalid = (field: string, message: string) =>
  new DomainError("invalid", "VALIDATION_FAILED", "Check the highlighted fields", {
    [field]: message,
  });

/**
 * One category write at a time per vault. The two-level rule and positions depend on other rows,
 * so two simultaneous changes could otherwise break them.
 */
function write<T>(userId: string, work: (tx: Tx, context: VaultContext) => Promise<T>) {
  return inVault(userId, nameTaken, async (tx, context) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`categories:${context.vaultId}`}, 0))`,
    );
    return work(tx, context);
  });
}

const present = (row: Row) => ({
  id: row.id,
  parentId: row.parentId,
  kind: row.kind,
  name: row.name,
  icon: row.icon,
  color: row.color,
  archived: row.archivedAt !== null,
});

/** Everything in the vault: a vault has few categories, and the tree is easier to build here. */
const allRows = (tx: Tx) =>
  tx
    .select()
    .from(categories)
    .orderBy(asc(categories.position), asc(categories.createdAt), asc(categories.id));

type Filter = { kind?: CategoryKind; includeArchived?: boolean };

async function readTree(tx: Tx, { kind, includeArchived }: Filter) {
  const rows = (await allRows(tx)).filter(
    (row) => (!kind || row.kind === kind) && (includeArchived || row.archivedAt === null),
  );
  return rows
    .filter((row) => row.parentId === null)
    .sort((a, b) => a.kind.localeCompare(b.kind))
    .flatMap((parent) => [parent, ...rows.filter((row) => row.parentId === parent.id)])
    .map(present);
}

async function find(tx: Tx, id: string) {
  const [row] = await tx.select().from(categories).where(eq(categories.id, id));
  if (!row) throw notFound();
  return row;
}

const childrenOf = (tx: Tx, id: string) =>
  tx.select().from(categories).where(eq(categories.parentId, id));

async function assertValidParent(tx: Tx, parentId: string, kind: CategoryKind) {
  const [parent] = await tx.select().from(categories).where(eq(categories.id, parentId));
  // Another vault's category is invisible here, so it reads the same as a missing one.
  if (!parent) throw invalid("parentId", "That parent category does not exist");
  if (parent.kind !== kind) throw invalid("parentId", `The parent must be an ${kind} category`);
  if (parent.parentId) throw invalid("parentId", "Subcategories cannot have their own");
  if (parent.archivedAt) throw invalid("parentId", "The parent category is archived");
}

/** The position after the last sibling. */
async function nextPosition(tx: Tx, kind: CategoryKind, parentId: string | null) {
  const [row] = await tx
    .select({ next: sql<number>`coalesce(max(${categories.position}) + 1, 0)::int` })
    .from(categories)
    .where(
      and(
        eq(categories.kind, kind),
        parentId ? eq(categories.parentId, parentId) : isNull(categories.parentId),
      ),
    );
  return row!.next;
}

/**
 * Adds each default the vault lacks, after the user's own. A top-level category with the same name,
 * even an archived one, counts as present, so nothing is duplicated or brought back.
 */
export async function insertDefaultCategories(tx: Tx, vaultId: string) {
  const taken = new Set(
    (await allRows(tx))
      .filter((row) => row.parentId === null)
      .map((row) => `${row.kind}:${row.name.toLowerCase()}`),
  );
  for (const item of DEFAULT_CATEGORIES) {
    if (taken.has(`${item.kind}:${item.name.toLowerCase()}`)) continue;
    const position = await nextPosition(tx, item.kind, null);
    await tx.insert(categories).values({ ...item, vaultId, position });
  }
}

export function addDefaultCategories(userId: string) {
  return write(userId, async (tx, { vaultId }) => {
    await insertDefaultCategories(tx, vaultId);
    return readTree(tx, {});
  });
}

export function listCategories(userId: string, filter: Filter = {}) {
  return inVault(userId, nameTaken, (tx) => readTree(tx, filter));
}

export function getCategory(userId: string, id: string) {
  return inVault(userId, nameTaken, async (tx) => present(await find(tx, id)));
}

export function createCategory(userId: string, input: z.input<typeof createCategorySchema>) {
  const data = createCategorySchema.parse(input);
  return write(userId, async (tx, { vaultId }) => {
    if (data.parentId) await assertValidParent(tx, data.parentId, data.kind);
    const position = await nextPosition(tx, data.kind, data.parentId);
    const [row] = await tx
      .insert(categories)
      .values({ ...data, vaultId, position })
      .returning();
    return present(row!);
  });
}

export function updateCategory(
  userId: string,
  id: string,
  input: z.input<typeof updateCategorySchema>,
) {
  const { parentId, ...changes } = updateCategorySchema.parse(input);
  return write(userId, async (tx) => {
    const current = await find(tx, id);
    const moving = parentId !== undefined && parentId !== current.parentId;
    if (moving && parentId) {
      if (parentId === id) throw invalid("parentId", "A category cannot contain itself");
      await assertValidParent(tx, parentId, current.kind);
      if ((await childrenOf(tx, id)).length > 0) {
        throw invalid("parentId", "Move its subcategories out first");
      }
    }
    const position = moving ? await nextPosition(tx, current.kind, parentId) : undefined;
    const [row] = await tx
      .update(categories)
      .set({ ...changes, ...(moving && { parentId, position }) })
      .where(eq(categories.id, id))
      .returning();
    return present(row!);
  });
}

export function orderCategories(userId: string, input: z.input<typeof orderCategoriesSchema>) {
  const { kind, parentId, ids } = orderCategoriesSchema.parse(input);
  return write(userId, async (tx) => {
    const siblings = (await allRows(tx)).filter(
      (row) => row.kind === kind && row.parentId === parentId && row.archivedAt === null,
    );
    const expected = new Set(siblings.map((row) => row.id));
    const complete =
      ids.length === expected.size &&
      new Set(ids).size === ids.length &&
      ids.every((id) => expected.has(id));
    if (!complete) throw invalid("ids", "List every category in this group exactly once");

    for (const [position, id] of ids.entries()) {
      await tx.update(categories).set({ position }).where(eq(categories.id, id));
    }
    return readTree(tx, { kind });
  });
}

export function archiveCategory(userId: string, id: string) {
  return write(userId, async (tx) => {
    const row = await find(tx, id);
    if (!row.archivedAt) {
      // One shared timestamp records which subcategories were archived together with the parent.
      const archivedAt = new Date();
      await tx
        .update(categories)
        .set({ archivedAt })
        .where(
          and(
            sql`(${categories.id} = ${id} or ${categories.parentId} = ${id})`,
            isNull(categories.archivedAt),
          ),
        );
    }
    return present(await find(tx, id));
  });
}

export function restoreCategory(userId: string, id: string) {
  return write(userId, async (tx) => {
    const row = await find(tx, id);
    if (!row.archivedAt) return present(row);
    if (row.parentId && (await find(tx, row.parentId)).archivedAt) {
      throw new DomainError("conflict", "PARENT_ARCHIVED", "Restore the parent category first");
    }
    const together = (await childrenOf(tx, id)).filter(
      (child) => child.archivedAt?.getTime() === row.archivedAt!.getTime(),
    );
    for (const item of [row, ...together]) {
      await tx.update(categories).set({ archivedAt: null }).where(eq(categories.id, item.id));
    }
    return present(await find(tx, id));
  });
}

export function deleteCategory(userId: string, id: string) {
  return write(userId, async (tx) => {
    await find(tx, id);
    if ((await childrenOf(tx, id)).length > 0) {
      throw new DomainError(
        "conflict",
        "CATEGORY_HAS_SUBCATEGORIES",
        "Delete or move its subcategories first",
      );
    }
    const [used] = await tx
      .select({ id: splits.id })
      .from(splits)
      .innerJoin(transactions, eq(transactions.id, splits.transactionId))
      .where(and(eq(splits.categoryId, id), isNull(transactions.deletedAt)))
      .limit(1);
    if (used) {
      throw new DomainError(
        "conflict",
        "CATEGORY_IN_USE",
        "Transactions use this category. Archive it instead.",
      );
    }
    const [scheduled] = await tx
      .select({ id: recurringRules.id })
      .from(recurringRules)
      .where(eq(recurringRules.categoryId, id))
      .limit(1);
    if (scheduled) {
      throw new DomainError(
        "conflict",
        "CATEGORY_IN_USE",
        "A recurring rule uses this category. Delete the rule or archive the category.",
      );
    }
    await purgeDeleted(tx, { categoryId: id });
    await tx.delete(categories).where(eq(categories.id, id));
  });
}
