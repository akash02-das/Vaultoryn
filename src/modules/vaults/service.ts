import { eq, sql } from "drizzle-orm";
import { userPreferences, vaultMembers, vaults } from "@/lib/db/schema";
import { setVaultContext, withUser, withVault } from "@/lib/db/tenant";
import { createVaultSchema, type CreateVaultInput } from "./validation";

/** The signed-in user's vault and preferences, or null before onboarding. */
export function getVault(userId: string) {
  return withVault(userId, async (tx, { vaultId, role }) => {
    const [vault] = await tx.select().from(vaults).where(eq(vaults.id, vaultId));
    const [preferences] = await tx
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId));
    if (!vault) return null;
    return { ...vault, role, numberFormat: preferences?.numberFormat ?? "south_asian" };
  });
}

/** Creates the user's vault. Safe to call twice: an existing vault is returned unchanged. */
export async function createVault(userId: string, input: CreateVaultInput) {
  const data = createVaultSchema.parse(input);
  const existing = await getVault(userId);
  if (existing) return existing.id;

  return withUser(userId, async (tx) => {
    const { rows } = await tx.execute<{ id: string }>(sql`select uuidv7() as id`);
    const vaultId = rows[0]!.id;
    await setVaultContext(tx, vaultId);
    await tx
      .insert(vaults)
      .values({ id: vaultId, name: data.name, baseCurrency: data.baseCurrency });
    await tx.insert(vaultMembers).values({ vaultId, userId, role: "owner" });
    await tx
      .insert(userPreferences)
      .values({ userId, numberFormat: data.numberFormat })
      .onConflictDoUpdate({
        target: userPreferences.userId,
        set: { numberFormat: data.numberFormat, updatedAt: new Date() },
      });
    return vaultId;
  });
}
