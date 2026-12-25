import { databaseCode, DomainError } from "@/lib/errors";
import type { Tx } from "./index";
import { withVault, type VaultContext } from "./tenant";

/**
 * `withVault` for services: a missing vault becomes an error, and so does breaking the one unique
 * rule the caller says a user can break.
 */
export async function inVault<T>(
  userId: string,
  duplicate: () => DomainError,
  work: (tx: Tx, context: VaultContext) => Promise<T>,
) {
  try {
    // Wrapped so that "no vault" can be told apart from a result that is itself null.
    const outcome = await withVault(userId, async (tx, context) => ({
      value: await work(tx, context),
    }));
    if (!outcome) {
      throw new DomainError("not_found", "VAULT_NOT_FOUND", "Create your vault first");
    }
    return outcome.value;
  } catch (error) {
    if (databaseCode(error) === "23505") throw duplicate();
    throw error;
  }
}
