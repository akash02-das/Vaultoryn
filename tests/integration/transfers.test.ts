import { beforeAll, describe, expect, it } from "vitest";
import { GET as ACCOUNT, DELETE as DELETE_ACCOUNT } from "@/app/api/v1/accounts/[id]/route";
import { POST as ADD_ACCOUNT } from "@/app/api/v1/accounts/route";
import { DELETE as DELETE_CATEGORY } from "@/app/api/v1/categories/[id]/route";
import { GET as CATEGORIES } from "@/app/api/v1/categories/route";
import { GET as OVERVIEW } from "@/app/api/v1/reports/overview/route";
import { GET as TRANSACTION } from "@/app/api/v1/transactions/[id]/route";
import { GET as TRANSACTIONS, POST as SPEND } from "@/app/api/v1/transactions/route";
import { DELETE, GET as ONE, PATCH } from "@/app/api/v1/transfers/[id]/route";
import { POST as RESTORE } from "@/app/api/v1/transfers/[id]/restore/route";
import { GET, POST } from "@/app/api/v1/transfers/route";
import { ctx, person, request } from "./helpers";

type Person = Awaited<ReturnType<typeof person>>;

const URL = "/api/v1/transfers";

async function setUp(email: string) {
  const me = await person(email);
  const open = async (name: string, currency: string, openingBalance: string) => {
    const response = await ADD_ACCOUNT(
      request("/api/v1/accounts", {
        method: "POST",
        cookie: me.cookie,
        body: { name, type: "bank", currency, openingBalance, openingDate: "2026-01-01" },
      }),
      ctx(""),
    );
    return (await response.json()).id as string;
  };
  const { categories } = await (
    await CATEGORIES(request("/api/v1/categories", { cookie: me.cookie }), ctx(""))
  ).json();
  const of = (kind: string) =>
    categories.find((c: { kind: string }) => c.kind === kind).id as string;
  return {
    ...me,
    bank: await open("Bank", "BDT", "10000"),
    cash: await open("Cash", "BDT", "0"),
    card: await open("Card", "BDT", "-3000"),
    dollars: await open("Dollars", "USD", "0"),
    expense: of("expense"),
    income: of("income"),
  };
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
  (await (await GET(request(`${URL}${query}`, { cookie: me.cookie }), ctx(""))).json()).transfers;
const balances = async (me: Person, ...ids: string[]) =>
  Promise.all(
    ids.map(async (id) => {
      const response = await ACCOUNT(
        request(`/api/v1/accounts/${id}`, { cookie: me.cookie }),
        ctx(id),
      );
      return (await response.json()).balance as string;
    }),
  );
const thisMonth = async (me: Person) =>
  (
    await (
      await OVERVIEW(request("/api/v1/reports/overview", { cookie: me.cookie }), ctx(""))
    ).json()
  ).months.at(-1) as { income: string; expense: string };

describe("transfers", () => {
  let me: Awaited<ReturnType<typeof setUp>>;
  const move = (extra: Record<string, string> = {}): Record<string, string> => ({
    fromAccountId: me.bank,
    toAccountId: me.cash,
    amount: "1,000",
    ...extra,
  });

  beforeAll(async () => {
    me = await setUp("transfer-owner@example.com");
  });

  it("moves money without counting it as income or expense; only the fee is spending", async () => {
    const response = await add(me, move({ feeAmount: "15", feeCategoryId: me.expense }));
    expect(response.status).toBe(201);
    const saved = await response.json();
    expect(saved).toMatchObject({
      amount: "1000.00",
      receivedAmount: "1000.00",
      currency: "BDT",
      feeAmount: "15.00",
    });
    expect(await balances(me, me.bank, me.cash)).toEqual(["8985.00", "1000.00"]);
    // Once, although the transfer has three entries.
    expect(await thisMonth(me)).toMatchObject({ income: "0.00", expense: "15.00" });

    // It is not an income or expense transaction.
    const transactions = await (
      await TRANSACTIONS(request("/api/v1/transactions", { cookie: me.cookie }), ctx(""))
    ).json();
    expect(transactions.transactions).toEqual([]);
    const asTransaction = await TRANSACTION(
      request(`/api/v1/transactions/${saved.id}`, { cookie: me.cookie }),
      ctx(saved.id),
    );
    expect(asTransaction.status).toBe(404);
    await remove(me, saved.id);
  });

  it("pays off a credit card", async () => {
    const { id } = await (await add(me, move({ toAccountId: me.card, amount: "3000" }))).json();
    expect(await balances(me, me.bank, me.card)).toEqual(["7000.00", "0.00"]);
    expect((await thisMonth(me)).expense).toBe("0.00");
    await remove(me, id);
  });

  it("keeps both amounts between currencies", async () => {
    const toDollars = move({ toAccountId: me.dollars, amount: "1200" });
    expect((await add(me, toDollars)).status).toBe(422);
    const saved = await (await add(me, { ...toDollars, receivedAmount: "10" })).json();
    expect(saved).toMatchObject({
      amount: "1200.00",
      currency: "BDT",
      receivedAmount: "10.00",
      receivedCurrency: "USD",
    });
    expect(await balances(me, me.bank, me.dollars)).toEqual(["8800.00", "10.00"]);
    await remove(me, saved.id);
  });

  it("rejects what does not make sense", async () => {
    const cases: [Record<string, string>, string][] = [
      [{ toAccountId: me.bank }, "toAccountId"],
      [{ amount: "0" }, "amount"],
      [{ receivedAmount: "999" }, "receivedAmount"],
      [{ feeAmount: "5" }, "feeCategoryId"],
      [{ feeCategoryId: me.expense }, "feeAmount"],
      [{ feeAmount: "5", feeCategoryId: me.income }, "feeCategoryId"],
      [{ date: "2999-01-01" }, "date"],
      [{ date: "2025-12-31" }, "date"],
    ];
    for (const [extra, field] of cases) {
      const response = await add(me, move(extra));
      expect(response.status, field).toBe(422);
      expect((await response.json()).error.fields, field).toHaveProperty(field);
    }
    expect(await balances(me, me.bank, me.cash)).toEqual(["10000.00", "0.00"]);
  });

  it("records a repeated submission once, even against an expense's key", async () => {
    const body = move({ idempotencyKey: crypto.randomUUID() });
    const responses = await Promise.all([add(me, body), add(me, body)]);
    const [first, second] = await Promise.all(responses.map((r) => r.json()));
    expect(second.id).toBe(first.id);
    expect((await add(me, { ...body, amount: "1" })).status).toBe(409);
    expect(await balances(me, me.cash)).toEqual(["1000.00"]);

    const spent = await SPEND(
      request("/api/v1/transactions", {
        method: "POST",
        cookie: me.cookie,
        body: {
          type: "expense",
          accountId: me.bank,
          categoryId: me.expense,
          amount: "1",
          idempotencyKey: body.idempotencyKey,
        },
      }),
      ctx(""),
    );
    expect(spent.status).toBe(409);
    await remove(me, first.id);
  });

  it("corrects, deletes and restores", async () => {
    const { id } = await (await add(me, move())).json();
    let response = await change(me, id, {
      amount: "500",
      feeAmount: "10",
      feeCategoryId: me.expense,
    });
    expect(response.status).toBe(200);
    expect(await balances(me, me.bank, me.cash)).toEqual(["9490.00", "500.00"]);

    response = await change(me, id, { feeAmount: null });
    expect((await response.json()).feeCategoryId).toBeNull();
    expect(await balances(me, me.bank)).toEqual(["9500.00"]);

    // Turning it into a currency exchange needs the amount that arrived.
    expect((await change(me, id, { toAccountId: me.dollars })).status).toBe(422);
    await change(me, id, { toAccountId: me.dollars, receivedAmount: "4" });
    expect(await balances(me, me.cash, me.dollars)).toEqual(["0.00", "4.00"]);
    // Sending from dollars instead needs an amount in dollars.
    expect((await change(me, id, { fromAccountId: me.dollars, toAccountId: me.bank })).status).toBe(
      422,
    );

    // Back to a taka account: what arrives follows what was sent again.
    const back = await (await change(me, id, { toAccountId: me.cash })).json();
    expect(back).toMatchObject({ receivedAmount: "500.00", receivedCurrency: "BDT" });
    await change(me, id, { toAccountId: me.dollars, receivedAmount: "4" });

    expect((await remove(me, id)).status).toBe(204);
    expect(await balances(me, me.bank, me.dollars)).toEqual(["10000.00", "0.00"]);
    expect(await list(me, `?accountId=${me.dollars}`)).toEqual([]);
    expect((await change(me, id, { amount: "1" })).status).toBe(404);
    expect((await restore(me, id)).status).toBe(200);
    expect(await list(me, `?accountId=${me.dollars}`)).toHaveLength(1);
    await remove(me, id);
  });

  it("protects accounts and the fee category while in use", async () => {
    const other = await setUp("transfer-usage@example.com");
    const { id } = await (
      await add(other, {
        fromAccountId: other.bank,
        toAccountId: other.cash,
        amount: "1",
        feeAmount: "1",
        feeCategoryId: other.expense,
      })
    ).json();
    const deleteCash = () =>
      DELETE_ACCOUNT(
        request(`/api/v1/accounts/${other.cash}`, { method: "DELETE", cookie: other.cookie }),
        ctx(other.cash),
      );
    const deleteCategory = () =>
      DELETE_CATEGORY(
        request(`/api/v1/categories/${other.expense}`, { method: "DELETE", cookie: other.cookie }),
        ctx(other.expense),
      );
    expect((await (await deleteCash()).json()).error.code).toBe("ACCOUNT_IN_USE");
    expect((await (await deleteCategory()).json()).error.code).toBe("CATEGORY_IN_USE");

    await remove(other, id);
    expect((await deleteCash()).status).toBe(204);
    // The other side of the removed transfer goes with it.
    expect(await balances(other, other.bank)).toEqual(["10000.00"]);
    expect((await read(other, id)).status).toBe(404);
    expect((await deleteCategory()).status).toBe(204);
  });

  it("keeps one person's transfers and accounts away from another's", async () => {
    const stranger = await setUp("transfer-stranger@example.com");
    const { id } = await (await add(me, move())).json();
    expect(await list(stranger)).toEqual([]);
    expect((await read(stranger, id)).status).toBe(404);
    expect((await change(stranger, id, { amount: "1" })).status).toBe(404);
    expect((await remove(stranger, id)).status).toBe(404);
    for (const body of [
      { fromAccountId: stranger.bank, toAccountId: me.cash, amount: "1" },
      { fromAccountId: me.bank, toAccountId: stranger.cash, amount: "1" },
    ]) {
      expect((await add(stranger, body)).status).toBe(422);
    }
    await remove(me, id);
  });
});
