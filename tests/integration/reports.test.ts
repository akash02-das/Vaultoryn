import { beforeAll, describe, expect, it } from "vitest";
import { POST as ADD_ACCOUNT } from "@/app/api/v1/accounts/route";
import { GET as CATEGORIES, POST as ADD_CATEGORY } from "@/app/api/v1/categories/route";
import { GET } from "@/app/api/v1/reports/overview/route";
import { DELETE } from "@/app/api/v1/transactions/[id]/route";
import { POST } from "@/app/api/v1/transactions/route";
import { todayIn } from "@/lib/dates";
import { ctx, person, request } from "./helpers";

type Person = Awaited<ReturnType<typeof person>>;

const today = todayIn("Asia/Dhaka");
const thisMonth = today.slice(0, 7);

const send = async (route: typeof POST, me: Person, path: `/api/v1/${string}`, body: object) => {
  const response = await route(request(path, { method: "POST", cookie: me.cookie, body }), ctx(""));
  expect(response.status).toBe(201);
  return response.json();
};

const overview = async (me: Person, query = "") =>
  (await GET(request(`/api/v1/reports/overview${query}`, { cookie: me.cookie }), ctx(""))).json();

describe("dashboard figures", () => {
  let me: Person;
  let removed: string;

  beforeAll(async () => {
    me = await person("report-owner@example.com");
    const open = (name: string, currency: string, openingBalance: string) =>
      send(ADD_ACCOUNT, me, "/api/v1/accounts", {
        name,
        type: "bank",
        currency,
        openingBalance,
        openingDate: "2026-01-01",
      });
    const taka = await open("Taka", "BDT", "10000");
    const dollars = await open("Dollars", "USD", "50");
    const { categories } = await (
      await CATEGORIES(request("/api/v1/categories", { cookie: me.cookie }), ctx(""))
    ).json();
    const id = (name: string) =>
      categories.find((c: { name: string }) => c.name === name).id as string;
    const sub = await send(ADD_CATEGORY, me, "/api/v1/categories", {
      name: "Lunch",
      kind: "expense",
      parentId: id("Food"),
    });
    const add = (categoryId: string, amount: string, extra: object = {}) =>
      send(POST, me, "/api/v1/transactions", {
        type: "expense",
        accountId: taka.id,
        categoryId,
        amount,
        ...extra,
      });

    await add(id("Salary"), "5000", { type: "income" });
    await add(id("Food"), "300");
    await add(sub.id, "200");
    await add(id("Food"), "100", { refund: true });
    await add(id("Transport"), "900");
    await add(id("Food"), "7", { accountId: dollars.id });
    removed = (await add(id("Food"), "999")).id;
    await DELETE(
      request(`/api/v1/transactions/${removed}`, { method: "DELETE", cookie: me.cookie }),
      ctx(removed),
    );
  });

  it("totals the month in the base currency, net of refunds and deletions", async () => {
    const report = await overview(me);
    expect(report).toMatchObject({ currency: "BDT", month: thisMonth });
    expect(report.months).toHaveLength(6);
    expect(report.months.at(-1)).toEqual({
      month: thisMonth,
      income: "5000.00",
      expense: "1300.00",
      savingsRate: 74,
    });
    expect(report.otherCurrencies).toEqual(["USD"]);
    // Largest first, with the subcategory counted in its parent.
    expect(
      report.spending.map((s: { name: string; amount: string }) => [s.name, s.amount]),
    ).toEqual([
      ["Transport", "900.00"],
      ["Food", "400.00"],
    ]);
  });

  it("follows net worth day by day, ending on today's figure", async () => {
    const { netWorth } = await overview(me, "?months=1");
    expect(netWorth[0].date).toBe(`${thisMonth}-01`);
    expect(netWorth.at(-1)).toEqual({ date: today, amount: "13700.00" });
  });

  it("rejects a silly range and shows a newcomer nothing of anyone else", async () => {
    const bad = await GET(
      request("/api/v1/reports/overview?months=99", { cookie: me.cookie }),
      ctx(""),
    );
    expect(bad.status).toBe(422);
    const report = await overview(await person("report-stranger@example.com"));
    expect(report).toMatchObject({ spending: [], netWorth: [], otherCurrencies: [] });
    expect(report.months.every((m: { income: string }) => m.income === "0.00")).toBe(true);
  });
});
