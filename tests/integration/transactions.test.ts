import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import {
  GET as ACCOUNT,
  PATCH as PATCH_ACCOUNT,
  DELETE as DELETE_ACCOUNT,
} from "@/app/api/v1/accounts/[id]/route";
import { POST as ARCHIVE_ACCOUNT } from "@/app/api/v1/accounts/[id]/archive/route";
import { POST as ADD_ACCOUNT } from "@/app/api/v1/accounts/route";
import { DELETE as DELETE_CATEGORY } from "@/app/api/v1/categories/[id]/route";
import { GET as CATEGORIES } from "@/app/api/v1/categories/route";
import { DELETE, GET as ONE, PATCH } from "@/app/api/v1/transactions/[id]/route";
import { POST as RESTORE } from "@/app/api/v1/transactions/[id]/restore/route";
import { GET, POST } from "@/app/api/v1/transactions/route";
import { withVault } from "@/lib/db/tenant";
import { splits, transactions } from "@/lib/db/schema";
import { ctx, person, request } from "./helpers";

type Person = Awaited<ReturnType<typeof person>>;

const URL = "/api/v1/transactions";

/** A person with a taka account holding 1,000, and one category of each kind. */
async function setUp(email: string) {
  const me = await person(email);
  const account = await openAccount(me, "Cash", "BDT", "1000", "2026-01-01");
  const list = await (
    await CATEGORIES(request("/api/v1/categories", { cookie: me.cookie }), ctx(""))
  ).json();
  const of = (kind: string) =>
    list.categories.find((c: { kind: string }) => c.kind === kind).id as string;
  return { ...me, account, expense: of("expense"), income: of("income") };
}

async function openAccount(
  me: Person,
  name: string,
  currency: string,
  openingBalance: string,
  openingDate: string,
) {
  const response = await ADD_ACCOUNT(
    request("/api/v1/accounts", {
      method: "POST",
      cookie: me.cookie,
      body: { name, type: "cash", currency, openingBalance, openingDate },
    }),
    ctx(""),
  );
  return (await response.json()).id as string;
}

const add = (me: Person, body: object) =>
  POST(request(URL, { method: "POST", cookie: me.cookie, body }), ctx(""));
const change = (me: Person, id: string, body: object) =>
  PATCH(request(`${URL}/${id}`, { method: "PATCH", cookie: me.cookie, body }), ctx(id));
const read = (me: Person, id: string) =>
  ONE(request(`${URL}/${id}`, { cookie: me.cookie }), ctx(id));
const remove = (me: Person, id: string) =>
  DELETE(request(`${URL}/${id}`, { method: "DELETE", cookie: me.cookie }), ctx(id));
const restore = (me: Person, id: string) =>
  RESTORE(request(`${URL}/${id}/restore`, { method: "POST", cookie: me.cookie }), ctx(id));
const list = async (me: Person, query = "") =>
  (await (await GET(request(`${URL}${query}`, { cookie: me.cookie }), ctx(""))).json())
    .transactions;
const balance = async (me: Person, id: string) =>
  (await (await ACCOUNT(request(`/api/v1/accounts/${id}`, { cookie: me.cookie }), ctx(id))).json())
    .balance as string;

describe("income and expenses", () => {
  let me: Awaited<ReturnType<typeof setUp>>;
  const spend = (extra: object = {}) => ({
    type: "expense",
    date: "2026-02-01",
    accountId: me.account,
    categoryId: me.expense,
    amount: "100",
    ...extra,
  });

  beforeAll(async () => {
    me = await setUp("tx-owner@example.com");
  });

  it("moves the balance down for an expense, up for income and refunds", async () => {
    const expense = await add(me, spend({ amount: "1,000.50", payee: " Shop ", notes: "" }));
    expect(expense.status).toBe(201);
    const saved = await expense.json();
    expect(saved).toMatchObject({
      amount: "1000.50",
      currency: "BDT",
      refund: false,
      payee: "Shop",
      notes: null,
      deleted: false,
    });
    expect(await balance(me, me.account)).toBe("-0.50");

    await add(me, spend({ type: "income", categoryId: me.income, amount: "500" }));
    const refund = await (await add(me, spend({ amount: "20", refund: true }))).json();
    expect(refund.refund).toBe(true);
    expect(await balance(me, me.account)).toBe("519.50");
    expect(await list(me)).toHaveLength(3);
  });

  it("rejects what does not make sense", async () => {
    const cases: [object, string][] = [
      [{ amount: "0" }, "amount"],
      [{ amount: "-5" }, "amount"],
      [{ amount: "1.234" }, "amount"],
      [{ categoryId: me.income }, "categoryId"],
      [{ type: "income", categoryId: me.income, refund: true }, "refund"],
      [{ date: "2999-01-01" }, "date"],
      [{ date: "2025-12-31" }, "date"],
      [{ originalAmount: "5" }, "originalCurrency"],
      [{ originalAmount: "5", originalCurrency: "BDT" }, "originalCurrency"],
    ];
    const before = await balance(me, me.account);
    for (const [extra, field] of cases) {
      const response = await add(me, spend(extra));
      expect(response.status, field).toBe(422);
      expect((await response.json()).error.fields, field).toHaveProperty(field);
    }
    expect(await balance(me, me.account)).toBe(before);
  });

  it("keeps the amount charged in another currency", async () => {
    const saved = await (
      await add(me, spend({ amount: "1200", originalAmount: "10", originalCurrency: "USD" }))
    ).json();
    expect(saved).toMatchObject({ amount: "1200.00", originalAmount: "10.00" });
    expect(saved.originalCurrency).toBe("USD");
    const cleared = await (
      await change(me, saved.id, { originalAmount: null, originalCurrency: null })
    ).json();
    expect(cleared).toMatchObject({ amount: "1200.00", originalCurrency: null });
  });

  it("records a repeated submission once", async () => {
    const before = (await list(me)).length;
    const body = spend({ idempotencyKey: crypto.randomUUID() });
    const responses = await Promise.all([add(me, body), add(me, body), add(me, body)]);
    const ids = await Promise.all(responses.map(async (r) => (await r.json()).id));
    expect(new Set(ids).size).toBe(1);
    expect((await list(me)).length).toBe(before + 1);

    expect((await add(me, { ...body, refund: true })).status).toBe(409);
    const different = await add(me, { ...body, amount: "101" });
    expect(different.status).toBe(409);
    expect((await different.json()).error.code).toBe("IDEMPOTENCY_KEY_REUSED");
  });

  it("corrects, deletes and restores", async () => {
    const account = await openAccount(me, "Wallet", "BDT", "1000", "2026-01-01");
    const { id } = await (await add(me, spend({ accountId: account }))).json();

    expect((await change(me, id, { amount: "300" })).status).toBe(200);
    expect(await balance(me, account)).toBe("700.00");
    expect((await change(me, id, {})).status).toBe(422);
    expect((await change(me, id, { type: "income" })).status).toBe(422);

    expect((await remove(me, id)).status).toBe(204);
    expect((await remove(me, id)).status).toBe(204);
    expect(await balance(me, account)).toBe("1000.00");
    expect((await list(me, `?accountId=${account}`)).length).toBe(0);
    expect((await list(me, `?accountId=${account}&deleted=true`)).length).toBe(1);
    expect((await change(me, id, { amount: "1" })).status).toBe(404);

    expect((await restore(me, id)).status).toBe(200);
    expect(await balance(me, account)).toBe("700.00");
  });

  it("asks for a new amount when the currency changes", async () => {
    const dollars = await openAccount(me, "Dollars", "USD", "0", "2026-01-01");
    const { id } = await (await add(me, spend())).json();
    expect((await change(me, id, { accountId: dollars })).status).toBe(422);
    const moved = await (await change(me, id, { accountId: dollars, amount: "1" })).json();
    expect(moved).toMatchObject({ currency: "USD", amount: "1.00" });
    expect(await balance(me, dollars)).toBe("-1.00");
  });

  it("does not let the opening date pass existing transactions", async () => {
    const account = await openAccount(me, "Dated", "BDT", "0", "2026-01-01");
    await add(me, spend({ accountId: account, date: "2026-03-01" }));
    const response = await PATCH_ACCOUNT(
      request(`/api/v1/accounts/${account}`, {
        method: "PATCH",
        cookie: me.cookie,
        body: { openingDate: "2026-04-01" },
      }),
      ctx(account),
    );
    expect(response.status).toBe(422);
  });

  it("protects accounts and categories that are in use", async () => {
    const other = await setUp("tx-usage@example.com");
    const body = {
      type: "expense",
      date: "2026-02-01",
      accountId: other.account,
      categoryId: other.expense,
      amount: "1",
    };
    const { id } = await (await add(other, body)).json();
    const deleteAccount = () =>
      DELETE_ACCOUNT(
        request(`/api/v1/accounts/${other.account}`, { method: "DELETE", cookie: other.cookie }),
        ctx(other.account),
      );
    const deleteCategory = () =>
      DELETE_CATEGORY(
        request(`/api/v1/categories/${other.expense}`, { method: "DELETE", cookie: other.cookie }),
        ctx(other.expense),
      );
    expect((await (await deleteAccount()).json()).error.code).toBe("ACCOUNT_IN_USE");
    expect((await (await deleteCategory()).json()).error.code).toBe("CATEGORY_IN_USE");

    // Archived: the old transaction can still be corrected, but nothing new goes there.
    await ARCHIVE_ACCOUNT(
      request(`/api/v1/accounts/${other.account}/archive`, {
        method: "POST",
        cookie: other.cookie,
      }),
      ctx(other.account),
    );
    expect((await add(other, body)).status).toBe(422);
    expect((await change(other, id, { amount: "2" })).status).toBe(200);

    await remove(other, id);
    expect((await deleteCategory()).status).toBe(204);
    expect((await deleteAccount()).status).toBe(204);
    expect((await read(other, id)).status).toBe(404);
  });

  it("keeps one person's transactions away from another's", async () => {
    const stranger = await setUp("tx-stranger@example.com");
    const { id } = await (await add(me, spend())).json();

    expect(await list(stranger)).toEqual([]);
    expect((await read(stranger, id)).status).toBe(404);
    expect((await change(stranger, id, { amount: "1" })).status).toBe(404);
    expect((await remove(stranger, id)).status).toBe(404);
    expect((await add(stranger, spend({ categoryId: stranger.expense }))).status).toBe(422);
    expect((await add(stranger, spend({ accountId: stranger.account }))).status).toBe(422);

    // The database itself refuses a split that points into another vault.
    const rows = await withVault(me.id, (tx) =>
      tx.select().from(transactions).where(eq(transactions.id, id)),
    );
    await expect(
      withVault(stranger.id, (tx, { vaultId }) =>
        tx.insert(splits).values({
          vaultId,
          transactionId: rows![0]!.id,
          categoryId: stranger.expense,
          kind: "expense",
          amountMinor: -1n,
        }),
      ),
    ).rejects.toThrow();
  });
});
