import { beforeAll, describe, expect, it } from "vitest";
import { POST as ADD_ACCOUNT } from "@/app/api/v1/accounts/route";
import { GET as ACTIVITY } from "@/app/api/v1/activity/route";
import { POST as ARCHIVE } from "@/app/api/v1/categories/[id]/archive/route";
import { GET as CATEGORIES, POST as ADD_CATEGORY } from "@/app/api/v1/categories/route";
import { GET as PAYEES } from "@/app/api/v1/payees/route";
import { DELETE } from "@/app/api/v1/transactions/[id]/route";
import { POST as BULK } from "@/app/api/v1/transactions/bulk-category/route";
import { POST as SPEND } from "@/app/api/v1/transactions/route";
import { POST as MOVE } from "@/app/api/v1/transfers/route";
import { ctx, person, request } from "./helpers";

type Person = Awaited<ReturnType<typeof person>>;
type Item = { id: string; type: string; payee?: string | null; amount: string };

const send = async (
  route: typeof SPEND,
  me: Person,
  path: `/api/v1/${string}`,
  body: object = {},
) => {
  const response = await route(request(path, { method: "POST", cookie: me.cookie, body }), ctx(""));
  return { status: response.status, body: await response.json() };
};

const search = async (me: Person, query = "") => {
  const response = await ACTIVITY(
    request(`/api/v1/activity${query}`, { cookie: me.cookie }),
    ctx(""),
  );
  return { status: response.status, ...(await response.json()) };
};

/** What each result is, in order: the payee, or the type where there is none. */
const names = async (me: Person, query = "") =>
  (await search(me, query)).items.map((i: Item) => i.payee ?? i.type);

describe("the transaction list", () => {
  let me: Person;
  let stranger: Person;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    me = await person("activity-owner@example.com");
    stranger = await person("activity-stranger@example.com");
    for (const [key, name, currency] of [
      ["bank", "City Bank", "BDT"],
      ["cash", "Wallet", "BDT"],
      ["usd", "Dollars", "USD"],
    ] as const) {
      ids[key] = (
        await send(ADD_ACCOUNT, me, "/api/v1/accounts", {
          name,
          type: "bank",
          currency,
          openingBalance: "100000",
          openingDate: "2026-01-01",
        })
      ).body.id;
    }
    const { categories } = await (
      await CATEGORIES(request("/api/v1/categories", { cookie: me.cookie }), ctx(""))
    ).json();
    for (const c of categories) ids[c.name] = c.id;
    ids.lunch = (
      await send(ADD_CATEGORY, me, "/api/v1/categories", {
        name: "Lunch",
        kind: "expense",
        parentId: ids.Food,
      })
    ).body.id;

    const spend = async (key: string, date: string, body: object) => {
      const response = await send(SPEND, me, "/api/v1/transactions", {
        type: "expense",
        accountId: ids.bank,
        categoryId: ids.Food,
        date,
        ...body,
      });
      expect(response.status).toBe(201);
      ids[key] = response.body.id;
    };
    await spend("tea", "2026-02-01", { payee: "Tea stall", amount: "20" });
    await spend("office", "2026-02-02", { payee: "Canteen", amount: "150", categoryId: ids.lunch });
    await spend("bus", "2026-02-03", {
      payee: "Green Line",
      amount: "900",
      categoryId: ids.Transport,
      notes: "100% refundable",
    });
    await spend("pay", "2026-02-04", {
      type: "income",
      payee: "Employer",
      amount: "50000",
      categoryId: ids.Salary,
    });
    await spend("software", "2026-02-05", {
      payee: "App store",
      amount: "8",
      accountId: ids.usd,
    });
    await spend("gone", "2026-02-06", { payee: "Deleted shop", amount: "1" });
    await DELETE(
      request(`/api/v1/transactions/${ids.gone}`, { method: "DELETE", cookie: me.cookie }),
      ctx(ids.gone!),
    );
    ids.move = (
      await send(MOVE, me, "/api/v1/transfers", {
        date: "2026-02-07",
        fromAccountId: ids.bank,
        toAccountId: ids.cash,
        amount: "500",
        feeAmount: "5",
        feeCategoryId: ids.Transport,
      })
    ).body.id;
  });

  it("lists everything once, newest first, without opening balances or deleted items", async () => {
    const all = await search(me);
    expect(all.total).toBe(6);
    expect(await names(me)).toEqual([
      "transfer",
      "App store",
      "Employer",
      "Green Line",
      "Canteen",
      "Tea stall",
    ]);
    expect(await names(me, "?deleted=true")).toEqual(["Deleted shop"]);
    expect(await names(me, "?order=asc&pageSize=2")).toEqual(["Tea stall", "Canteen"]);
  });

  it("pages without skipping or repeating", async () => {
    const seen: string[] = [];
    for (const page of [1, 2, 3, 4]) {
      const result = await search(me, `?pageSize=2&page=${page}`);
      expect(result.total).toBe(6);
      seen.push(...result.items.map((i: Item) => i.id));
    }
    expect(seen).toHaveLength(6);
    expect(new Set(seen).size).toBe(6);
  });

  it("searches payee, notes, category and account names, taking % literally", async () => {
    expect(await names(me, "?q=tea")).toEqual(["Tea stall"]);
    expect(await names(me, "?q=100%25")).toEqual(["Green Line"]);
    expect(await names(me, "?q=lunch")).toEqual(["Canteen"]);
    expect(await names(me, "?q=wallet")).toEqual(["transfer"]);
    expect(await names(me, "?q=%25%25")).toEqual([]);
  });

  it("combines filters", async () => {
    expect(await names(me, "?type=income")).toEqual(["Employer"]);
    expect(await names(me, `?accountId=${ids.cash}`)).toEqual(["transfer"]);
    // A parent category includes its subcategories.
    expect(await names(me, `?categoryId=${ids.Food}`)).toEqual([
      "App store",
      "Canteen",
      "Tea stall",
    ]);
    // A transfer is found by the category of its fee.
    expect(await names(me, `?categoryId=${ids.Transport}`)).toEqual(["transfer", "Green Line"]);
    expect(await names(me, "?from=2026-02-02&to=2026-02-03")).toEqual(["Green Line", "Canteen"]);
    expect(await names(me, "?currency=BDT&minAmount=100&maxAmount=900&type=expense")).toEqual([
      "Green Line",
      "Canteen",
    ]);
    expect(await names(me, "?currency=USD")).toEqual(["App store"]);
  });

  it("sorts by amount within one currency", async () => {
    expect(await names(me, "?currency=BDT&sort=amount")).toEqual([
      "Employer",
      "Green Line",
      "transfer",
      "Canteen",
      "Tea stall",
    ]);
  });

  it("explains filters that cannot work", async () => {
    for (const [query, field] of [
      ["?sort=amount", "sort"],
      ["?minAmount=5", "minAmount"],
      ["?currency=BDT&maxAmount=abc", "maxAmount"],
      ["?from=2026-03-01&to=2026-02-01", "to"],
    ] as const) {
      const result = await search(me, query);
      expect(result.status, query).toBe(422);
      expect(result.error.fields, query).toHaveProperty(field);
    }
    expect((await search(me, "?pageSize=500")).status).toBe(422);
  });

  it("changes many categories at once, or none", async () => {
    const bulk = (who: Person, list: string[], categoryId: string) =>
      send(BULK, who, "/api/v1/transactions/bulk-category", { ids: list, categoryId });
    const { tea, office, pay, move, gone } = ids as Record<string, string>;

    for (const [list, category, status] of [
      [[tea!, pay!], ids.Groceries!, 422],
      [[tea!, move!], ids.Groceries!, 422],
      [[tea!], ids.Salary!, 422],
      [[tea!, gone!], ids.Groceries!, 404],
      [[tea!, crypto.randomUUID()], ids.Groceries!, 404],
    ] as const) {
      expect((await bulk(me, [...list], category)).status).toBe(status);
    }
    expect((await bulk(stranger, [tea!], ids.Groceries!)).status).toBe(404);
    expect(await names(me, `?categoryId=${ids.Groceries}`)).toEqual([]);

    const done = await bulk(me, [tea!, office!, tea!], ids.Groceries!);
    expect(done.body).toEqual({ updated: 2 });
    expect(await names(me, `?categoryId=${ids.Groceries}`)).toEqual(["Canteen", "Tea stall"]);
  });

  it("suggests payees with what was used last", async () => {
    const payees = async (who: Person, query = "") =>
      (
        await (
          await PAYEES(request(`/api/v1/payees${query}`, { cookie: who.cookie }), ctx(""))
        ).json()
      ).payees;
    // The same payee typed differently is one suggestion, with the latest choice.
    await send(SPEND, me, "/api/v1/transactions", {
      type: "expense",
      date: "2026-03-01",
      accountId: ids.cash,
      categoryId: ids.Transport,
      payee: "tea STALL",
      amount: "25",
    });
    const list = await payees(me);
    expect(list.map((p: { payee: string }) => p.payee)).toEqual([
      "tea STALL",
      "App store",
      "Green Line",
      "Canteen",
    ]);
    expect(list[0]).toMatchObject({ categoryId: ids.Transport, accountId: ids.cash });
    expect(await payees(me, "?type=income")).toHaveLength(1);

    await ARCHIVE(
      request(`/api/v1/categories/${ids.Transport}/archive`, {
        method: "POST",
        cookie: me.cookie,
      }),
      ctx(ids.Transport!),
    );
    expect((await payees(me))[0].categoryId).toBeNull();
  });

  it("shows another person none of it", async () => {
    expect((await search(stranger)).total).toBe(0);
    expect((await search(stranger, `?accountId=${ids.bank}`)).total).toBe(0);
    expect((await search(stranger, `?categoryId=${ids.Food}&q=tea`)).total).toBe(0);
    const payees = await PAYEES(request("/api/v1/payees", { cookie: stranger.cookie }), ctx(""));
    expect((await payees.json()).payees).toEqual([]);
  });
});
