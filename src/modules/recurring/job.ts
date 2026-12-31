/** The scheduled run: every user's vault in turn, under the same isolation as a request. */
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { DomainError } from "@/lib/errors";
import { runRecurring } from "./service";

export async function runAllRecurring() {
  const total = { vaults: 0, posted: 0, failedVaults: 0 };
  for (const { id } of await db.select({ id: user.id }).from(user)) {
    try {
      total.posted += (await runRecurring(id)).posted;
      total.vaults += 1;
    } catch (error) {
      // Signed up but never set up a vault.
      if (error instanceof DomainError && error.code === "VAULT_NOT_FOUND") continue;
      // One vault's trouble does not stop the others. No details: they could hold amounts.
      console.error("[recurring] a vault failed", (error as Error)?.name);
      total.failedVaults += 1;
    }
  }
  return total;
}
