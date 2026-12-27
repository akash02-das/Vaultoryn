import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db, pool } from "@/lib/db";
import { currencies, user, userPreferences, vaultMembers, vaults } from "@/lib/db/schema";
import { setVaultContext, withUser, withVault } from "@/lib/db/tenant";
import { CURRENCIES } from "@/lib/money/currencies";
import { createVault, getVault } from "@/modules/vaults/service";

// Drizzle wraps driver errors; the PostgreSQL message is on `cause`.
const rlsViolation = { cause: { message: expect.stringContaining("row-level security") } };

let aliceVault: string;
let bobVault: string;

beforeAll(async () => {
  for (const id of ["alice", "bob"]) {
    await db.insert(user).values({ id, name: id, email: `${id}@example.test` });
  }
  aliceVault = await createVault("alice", { name: "Alice", baseCurrency: "BDT" });
  bobVault = await createVault("bob", { name: "Bob", baseCurrency: "USD" });
});

afterAll(() => pool.end());

describe("vaults", () => {
  it("gives each user their own vault with their own preferences", async () => {
    expect(await getVault("alice")).toMatchObject({ id: aliceVault, baseCurrency: "BDT" });
    expect(await getVault("bob")).toMatchObject({ id: bobVault, baseCurrency: "USD" });
    expect(aliceVault).not.toBe(bobVault);
  });

  it("does not create a second vault", async () => {
    expect(await createVault("alice", { name: "Again" })).toBe(aliceVault);
  });
});

describe("row-level security", () => {
  it("runs as a role that cannot bypass it", async () => {
    const { rows } = await db.execute(
      sql`select rolsuper, rolbypassrls from pg_roles where rolname = current_user`,
    );
    expect(rows[0]).toEqual({ rolsuper: false, rolbypassrls: false });
  });

  it("shows nothing without a context", async () => {
    expect(await db.select().from(vaults)).toEqual([]);
    expect(await db.select().from(vaultMembers)).toEqual([]);
    expect(await db.select().from(userPreferences)).toEqual([]);
  });

  it("returns only the current vault, even for an unfiltered query", async () => {
    const seen = await withVault("alice", (tx) => tx.select().from(vaults));
    expect(seen?.map((v) => v.id)).toEqual([aliceVault]);
    const members = await withVault("alice", (tx) => tx.select().from(vaultMembers));
    expect(members?.map((m) => m.userId)).toEqual(["alice"]);
  });

  it("cannot update or delete another user's rows", async () => {
    await withVault("alice", async (tx) => {
      await tx.update(vaults).set({ name: "Hacked" }).where(eq(vaults.id, bobVault));
      await tx.delete(vaults).where(eq(vaults.id, bobVault));
      await tx.delete(vaultMembers).where(eq(vaultMembers.userId, "bob"));
      await tx.delete(userPreferences).where(eq(userPreferences.userId, "bob"));
    });
    expect(await getVault("bob")).toMatchObject({ id: bobVault, name: "Bob" });
  });

  it("cannot join someone else's vault", async () => {
    await expect(
      withUser("alice", async (tx) => {
        await setVaultContext(tx, aliceVault);
        await tx
          .insert(vaultMembers)
          .values({ vaultId: bobVault, userId: "alice", role: "editor" });
      }),
    ).rejects.toMatchObject(rlsViolation);
  });

  it("cannot write preferences for another user", async () => {
    await expect(
      withUser("alice", (tx) => tx.insert(userPreferences).values({ userId: "bob" })),
    ).rejects.toMatchObject(rlsViolation);
  });

  it("does not leak context between transactions on a pooled connection", async () => {
    await Promise.all(Array.from({ length: 10 }, () => withVault("alice", async () => null)));
    const results = await Promise.all(Array.from({ length: 10 }, () => db.select().from(vaults)));
    expect(results.flat()).toEqual([]);
  });

  // Guards future phases: a new table without policies fails here.
  it("is forced on every table outside authentication and reference data", async () => {
    const { rows } = await db.execute<{ name: string }>(sql`
      select relname as name from pg_class
      where relnamespace = 'public'::regnamespace and relkind in ('r', 'p')
        and not (relrowsecurity and relforcerowsecurity)
      order by relname`);
    expect(rows.map((r) => r.name)).toEqual([
      "account",
      "currencies",
      "exchange_rates",
      "rate_limit",
      "session",
      "user",
      "verification",
    ]);
  });
});

describe("currencies", () => {
  it("matches the list in code", async () => {
    const rows = await db.select().from(currencies);
    const stored = Object.fromEntries(rows.map(({ code, ...rest }) => [code, rest]));
    expect(stored).toEqual(CURRENCIES);
  });
});
