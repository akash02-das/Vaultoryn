import { and, eq, inArray, isNotNull } from "drizzle-orm";
import type { Tx } from "@/lib/db";
import { entries, splits, transactions } from "@/lib/db/schema";

/**
 * Removes deleted transactions for good when the account or category they point at is being
 * deleted, so that what the user already threw away does not block it.
 */
export async function purgeDeleted(tx: Tx, of: { accountId: string } | { categoryId: string }) {
  const referring =
    "accountId" in of
      ? tx
          .select({ id: entries.transactionId })
          .from(entries)
          .where(eq(entries.accountId, of.accountId))
      : tx
          .select({ id: splits.transactionId })
          .from(splits)
          .where(eq(splits.categoryId, of.categoryId));
  await tx
    .delete(transactions)
    .where(and(isNotNull(transactions.deletedAt), inArray(transactions.id, referring)));
}
