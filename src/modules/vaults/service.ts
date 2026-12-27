import { eq, sql } from "drizzle-orm";
import type { z } from "zod";
import { userPreferences, vaultMembers, vaults } from "@/lib/db/schema";
import { setVaultContext, withUser, withVault } from "@/lib/db/tenant";
import { insertDefaultCategories } from "@/modules/categories/service";
import {
  createVaultSchema,
  updatePreferencesSchema,
  updateVaultSchema,
  type CreateVaultInput,
} from "./validation";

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
    await insertDefaultCategories(tx, vaultId);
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

/** Returns null when the user has no vault, or may not change it. */
export async function updateVault(userId: string, input: z.input<typeof updateVaultSchema>) {
  const data = updateVaultSchema.parse(input);
  const updated = await withVault(userId, async (tx, { vaultId, role }) => {
    if (role !== "owner") return false;
    await tx.update(vaults).set(data).where(eq(vaults.id, vaultId));
    return true;
  });
  return updated ? getVault(userId) : null;
}

export function getPreferences(userId: string) {
  return withUser(userId, async (tx) => {
    const [row] = await tx
      .select({ numberFormat: userPreferences.numberFormat })
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId));
    return row ?? { numberFormat: "south_asian" as const };
  });
}

export async function updatePreferences(
  userId: string,
  input: z.input<typeof updatePreferencesSchema>,
) {
  const { numberFormat } = updatePreferencesSchema.parse(input);
  await withUser(userId, (tx) =>
    tx
      .insert(userPreferences)
      .values({ userId, numberFormat })
      .onConflictDoUpdate({
        target: userPreferences.userId,
        set: { numberFormat, updatedAt: new Date() },
      }),
  );
  return { numberFormat };
}
