import { and, eq, sql } from "drizzle-orm";
import { db, type Tx } from "./index";
import { vaultMembers } from "./schema";

/**
 * Row-level security reads these settings. They are transaction-local (third argument `true`),
 * so they can never leak to the next request that reuses a pooled connection.
 */
export async function setUserContext(tx: Tx, userId: string) {
  await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
}

export async function setVaultContext(tx: Tx, vaultId: string) {
  await tx.execute(sql`select set_config('app.vault_id', ${vaultId}, true)`);
}

export function withUser<T>(userId: string, work: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await setUserContext(tx, userId);
    return work(tx);
  });
}

export type VaultContext = { userId: string; vaultId: string; role: "owner" | "editor" | "viewer" };

/**
 * Runs `work` inside the signed-in user's vault. The vault is looked up from membership and is
 * never taken from client input. `userId` must come from the server-side session.
 */
export function withVault<T>(
  userId: string,
  work: (tx: Tx, context: VaultContext) => Promise<T>,
): Promise<T | null> {
  return withUser(userId, async (tx) => {
    const [membership] = await tx
      .select({ vaultId: vaultMembers.vaultId, role: vaultMembers.role })
      .from(vaultMembers)
      .where(and(eq(vaultMembers.userId, userId), eq(vaultMembers.role, "owner")))
      .limit(1);
    if (!membership) return null;
    await setVaultContext(tx, membership.vaultId);
    return work(tx, { userId, ...membership });
  });
}
