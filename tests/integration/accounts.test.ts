import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.PASSWORD_BREACH_CHECK = "false";
  process.env.ALLOWED_SIGNUP_EMAILS = "";
});
vi.mock("@/lib/mail", () => ({ sendMail: async () => {} }));

import * as archive from "@/app/api/v1/accounts/[id]/archive/route";
import * as restore from "@/app/api/v1/accounts/[id]/restore/route";
import * as one from "@/app/api/v1/accounts/[id]/route";
import * as list from "@/app/api/v1/accounts/route";
import * as summary from "@/app/api/v1/accounts/summary/route";
import { db, pool } from "@/lib/db";
import { accounts, entries, transactions } from "@/lib/db/schema";
import { withVault } from "@/lib/db/tenant";
import { todayIn } from "@/lib/dates";
import { createVault } from "@/modules/vaults/service";
import { request, signedInUser } from "./helpers";

type User = { id: string; cookie: string };
let rana: User;
let sumi: User;
let novault: User;

async function person(email: string, vault = true): Promise<User> {
  const cookie = await signedInUser(email);
  const { rows } = await db.execute<{ id: string }>(
    sql`select id from "user" where email = ${email}`,
  );
  if (vault) await createVault(rows[0]!.id, { name: email });
  return { id: rows[0]!.id, cookie };
}

beforeAll(async () => {
  rana = await person("rana@example.test");
  sumi = await person("sumi@example.test");
  novault = await person("novault@example.test", false);
});
afterAll(() => pool.end());

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const url = (path = "") => `/api/v1/accounts${path}`;

const create = (user: User, body: object) =>
  list.POST(request(url(), { method: "POST", cookie: user.cookie, body }));
const read = (user: User, id: string) =>
  one.GET(request(url(`/${id}`), { cookie: user.cookie }), ctx(id));
const patch = (user: User, id: string, body: object) =>
  one.PATCH(request(url(`/${id}`), { method: "PATCH", cookie: user.cookie, body }), ctx(id));
const remove = (user: User, id: string) =>
  one.DELETE(request(url(`/${id}`), { method: "DELETE", cookie: user.cookie }), ctx(id));
const action = (route: typeof archive, name: string, user: User, id: string) =>
  route.POST(request(url(`/${id}/${name}`), { method: "POST", cookie: user.cookie }), ctx(id));
const names = async (user: User, query = "") => {
  const response = await list.GET(request(url(query), { cookie: user.cookie }));
  return (await response.json()).accounts.map((a: { name: string }) => a.name);
};
const totals = async (user: User) =>
  (await summary.GET(request(url("/summary"), { cookie: user.cookie }))).json();

async function added(user: User, body: object) {
  const response = await create(user, body);
  expect(response.status).toBe(201);
  return response.json();
}

describe("accounts", () => {
  it("starts empty", async () => {
    expect(await names(rana)).toEqual([]);
    expect(await totals(rana)).toMatchObject({ netWorth: "0.00", otherCurrencies: [] });
  });

  it("needs a vault", async () => {
    const response = await create(novault, { name: "x", type: "cash", currency: "BDT" });
    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe("VAULT_NOT_FOUND");
  });

  it("records an opening balance, typed with lakh grouping", async () => {
    const account = await added(rana, {
      name: "City Bank",
      type: "bank",
      currency: "BDT",
      openingBalance: "1,25,000.50",
      openingDate: "2026-01-01",
    });
    expect(account).toMatchObject({
      balance: "125000.50",
      openingBalance: "125000.50",
      openingDate: "2026-01-01",
      archived: false,
      includeInNetWorth: true,
    });
    expect(await (await read(rana, account.id)).json()).toEqual(account);
  });

  it("defaults to zero, dated today in the vault timezone", async () => {
    const account = await added(rana, { name: "Wallet", type: "cash", currency: "BDT" });
    expect(account).toMatchObject({ balance: "0.00", openingDate: todayIn("Asia/Dhaka") });
  });

  it("totals assets and debts, keeping other currencies apart", async () => {
    await added(rana, {
      name: "Card",
      type: "credit_card",
      currency: "BDT",
      openingBalance: "-5000",
    });
    await added(rana, { name: "Dollars", type: "savings", currency: "USD", openingBalance: "200" });
    await added(rana, {
      name: "Hidden",
      type: "cash",
      currency: "BDT",
      openingBalance: "999",
      includeInNetWorth: false,
    });
    expect(await totals(rana)).toEqual({
      baseCurrency: "BDT",
      netWorth: "120000.50",
      assets: "125000.50",
      liabilities: "-5000.00",
      otherCurrencies: [{ currency: "USD", balance: "200.00" }],
    });
  });

  it("keeps very large balances exact", async () => {
    const big = "90000000000000000.01";
    const account = await added(sumi, {
      name: "Big",
      type: "investment",
      currency: "BDT",
      openingBalance: big,
    });
    expect(account.balance).toBe(big);
    await added(sumi, {
      name: "Big two",
      type: "investment",
      currency: "BDT",
      openingBalance: big,
    });
    // The total is larger than one database column can hold.
    expect((await totals(sumi)).netWorth).toBe("180000000000000000.02");
  });

  it.each([
    ["no name", { type: "cash", currency: "BDT" }, "name"],
    ["unknown type", { name: "x", type: "crypto", currency: "BDT" }, "type"],
    ["unknown currency", { name: "x", type: "cash", currency: "XYZ" }, "currency"],
    [
      "number instead of text",
      { name: "x", type: "cash", currency: "BDT", openingBalance: 5 },
      "openingBalance",
    ],
    [
      "bad grouping",
      { name: "x", type: "cash", currency: "BDT", openingBalance: "1,5" },
      "openingBalance",
    ],
    [
      "yen with decimals",
      { name: "x", type: "cash", currency: "JPY", openingBalance: "1.5" },
      "openingBalance",
    ],
    [
      "impossible date",
      { name: "x", type: "cash", currency: "BDT", openingDate: "2026-02-30" },
      "openingDate",
    ],
    [
      "future date",
      { name: "x", type: "cash", currency: "BDT", openingDate: "2099-01-01" },
      "openingDate",
    ],
    ["foreign vault", { name: "x", type: "cash", currency: "BDT", vaultId: "x" }, "body"],
  ])("rejects %s", async (_case, body, field) => {
    const response = await create(rana, body);
    expect(response.status).toBe(422);
    expect((await response.json()).error.fields).toHaveProperty(field);
    expect(await names(rana)).toHaveLength(5);
  });

  it("refuses a second active account with the same name, ignoring case", async () => {
    const response = await create(rana, { name: "city bank", type: "bank", currency: "BDT" });
    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe("ACCOUNT_NAME_TAKEN");
    // Another user may use it.
    expect((await create(sumi, { name: "City Bank", type: "bank", currency: "BDT" })).status).toBe(
      201,
    );
  });

  it("edits details and corrects the opening balance, but not the currency", async () => {
    const account = await added(rana, { name: "bKash", type: "mobile_wallet", currency: "BDT" });
    const changed = await patch(rana, account.id, {
      name: "bKash personal",
      openingBalance: "750.25",
      openingDate: "2026-03-05",
    });
    expect(await changed.json()).toMatchObject({
      name: "bKash personal",
      balance: "750.25",
      openingDate: "2026-03-05",
    });
    expect((await patch(rana, account.id, { currency: "USD" })).status).toBe(422);
    expect((await patch(rana, account.id, {})).status).toBe(422);
    expect((await patch(rana, account.id, { openingDate: "2099-01-01" })).status).toBe(422);
    expect((await patch(rana, account.id, { name: "City Bank" })).status).toBe(409);
  });

  it("does not half-apply a change that fails", async () => {
    const account = await added(rana, { name: "Atomic", type: "cash", currency: "BDT" });
    const response = await patch(rana, account.id, { name: "Renamed", openingBalance: "abc" });
    expect(response.status).toBe(422);
    expect((await (await read(rana, account.id)).json()).name).toBe("Atomic");
    expect((await remove(rana, account.id)).status).toBe(204);
  });

  it("archives and restores", async () => {
    const before = (await totals(rana)).netWorth;
    const account = await added(rana, {
      name: "Old",
      type: "bank",
      currency: "BDT",
      openingBalance: "100",
    });
    const archived = await action(archive, "archive", rana, account.id);
    expect((await archived.json()).archived).toBe(true);
    expect(await names(rana)).not.toContain("Old");
    expect(await names(rana, "?includeArchived=true")).toContain("Old");
    expect((await totals(rana)).netWorth).toBe(before);

    // The name is free while archived, so restoring can clash.
    const replacement = await added(rana, { name: "Old", type: "bank", currency: "BDT" });
    expect((await action(restore, "restore", rana, account.id)).status).toBe(409);
    await remove(rana, replacement.id);
    expect((await action(restore, "restore", rana, account.id)).status).toBe(200);
  });

  it("deletes an unused account with its opening record", async () => {
    const account = await added(rana, { name: "Mistake", type: "cash", currency: "BDT" });
    const count = async () =>
      (await withVault(rana.id, (tx) => tx.select().from(transactions)))!.length;
    const before = await count();
    expect((await remove(rana, account.id)).status).toBe(204);
    expect(await count()).toBe(before - 1);
    expect((await read(rana, account.id)).status).toBe(404);
  });

  it("will not delete an account with history", async () => {
    const account = await added(rana, { name: "Used", type: "cash", currency: "BDT" });
    // Transactions get their own API in Phase 3; insert one directly.
    await withVault(rana.id, async (tx, { vaultId }) => {
      const [t] = await tx
        .insert(transactions)
        .values({ vaultId, type: "expense", date: "2026-05-01" })
        .returning();
      await tx.insert(entries).values({
        vaultId,
        transactionId: t!.id,
        accountId: account.id,
        amountMinor: -100n,
        currency: "BDT",
      });
    });
    const response = await remove(rana, account.id);
    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe("ACCOUNT_IN_USE");
    expect((await (await read(rana, account.id)).json()).balance).toBe("-1.00");
  });
});

describe("isolation between users", () => {
  it("hides another user's account from every operation", async () => {
    const mine = await added(rana, { name: "Private", type: "bank", currency: "BDT" });
    for (const response of [
      await read(sumi, mine.id),
      await patch(sumi, mine.id, { name: "Taken" }),
      await remove(sumi, mine.id),
      await action(archive, "archive", sumi, mine.id),
      await action(restore, "restore", sumi, mine.id),
    ]) {
      expect(response.status).toBe(404);
    }
    expect((await (await read(rana, mine.id)).json()).name).toBe("Private");
    expect(await names(sumi)).not.toContain("Private");
  });

  it("is enforced by the database even for unfiltered or forged writes", async () => {
    const theirs = (await withVault(sumi.id, (tx) => tx.select().from(accounts)))!;
    const seen = (await withVault(rana.id, (tx) => tx.select().from(accounts)))!;
    expect(seen.map((a) => a.id)).not.toContain(theirs[0]!.id);

    // An entry in Rana's vault cannot point at Sumi's account.
    await expect(
      withVault(rana.id, async (tx, { vaultId }) => {
        const [t] = await tx
          .insert(transactions)
          .values({ vaultId, type: "expense", date: "2026-05-01" })
          .returning();
        await tx.insert(entries).values({
          vaultId,
          transactionId: t!.id,
          accountId: theirs[0]!.id,
          amountMinor: -1n,
          currency: "BDT",
        });
      }),
    ).rejects.toMatchObject({ cause: { code: "23503" } });
  });

  it("keeps an entry in its account's currency", async () => {
    await expect(
      withVault(rana.id, async (tx, { vaultId }) => {
        const [account] = await tx.select().from(accounts).limit(1);
        const [t] = await tx
          .insert(transactions)
          .values({ vaultId, type: "expense", date: "2026-05-01" })
          .returning();
        await tx.insert(entries).values({
          vaultId,
          transactionId: t!.id,
          accountId: account!.id,
          amountMinor: -1n,
          currency: account!.currency === "EUR" ? "GBP" : "EUR",
        });
      }),
    ).rejects.toMatchObject({ cause: { code: "23503" } });
  });
});

describe("requests", () => {
  it("needs a session, our origin and a real id", async () => {
    expect((await list.GET(request(url()))).status).toBe(401);
    const forged = request(url(), {
      method: "POST",
      cookie: rana.cookie,
      origin: "https://evil.example",
      body: {},
    });
    expect((await list.POST(forged)).status).toBe(403);
    expect((await read(rana, "not-a-uuid")).status).toBe(404);
    expect(
      (await list.GET(request(url("?includeArchived=yes"), { cookie: rana.cookie }))).status,
    ).toBe(422);
  });
});
