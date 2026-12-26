import { beforeAll, describe, expect, it } from "vitest";
import { POST as ADD_ACCOUNT } from "@/app/api/v1/accounts/route";
import { GET as ACTIVITY } from "@/app/api/v1/activity/route";
import { GET as CATEGORIES, POST as ADD_CATEGORY } from "@/app/api/v1/categories/route";
import { GET } from "@/app/api/v1/reports/period/route";
import { DELETE } from "@/app/api/v1/transactions/[id]/route";
import { POST as ADD } from "@/app/api/v1/transactions/route";
import { POST as TRANSFER } from "@/app/api/v1/transfers/route";
import { todayIn } from "@/lib/dates";
import { ctx, person, request, type Person } from "./helpers";

let me: Person;
let other: Person;
const ids: Record<string, string> = {};

async function call(
  route: typeof ADD,
  who: Person,
  path: string,
  method = "GET",
  body?: object,
  id = "",
) {
  const response = await route(request(path, { method, cookie: who.cookie, body }), ctx(id));
  return { status: response.status, body: response.status === 204 ? null : await response.json() };
}
const report = async (query = "", who = me) =>
  (await call(GET, who, `/api/v1/reports/period${query}`)).body;
const march = "?from=2026-03-01&to=2026-03-31";

beforeAll(async () => {
  me = await person("period-owner@example.com");
  other = await person("period-other@example.com");
  const open = async (name: string) =>
    (
      await call(ADD_ACCOUNT, me, "/api/v1/accounts", "POST", {
        name,
        type: "bank",
        currency: "BDT",
        openingBalance: "1000",
        openingDate: "2026-01-01",
      })
    ).body.id as string;
  const bank = await open("Bank");
  const cash = await open("Cash");
  const { categories } = (await call(CATEGORIES, me, "/api/v1/categories")).body;
  for (const c of categories) ids[c.name] = c.id;
  ids.Lunch = (
    await call(ADD_CATEGORY, me, "/api/v1/categories", "POST", {
      name: "Lunch",
      kind: "expense",
      parentId: ids.Food,
    })
  ).body.id;

  const add = async (category: string, amount: string, date: string, extra: object = {}) => {
    const result = await call(ADD, me, "/api/v1/transactions", "POST", {
      type: "expense",
      accountId: bank,
      categoryId: ids[category],
      amount,
      date,
      ...extra,
    });
    expect(result.status).toBe(201);
    return result.body;
  };
  await add("Salary", "4000", "2026-02-01", { type: "income" });
  await add("Food", "500", "2026-02-10");
  await add("Salary", "5000", "2026-03-01", { type: "income" });
  await add("Food", "300", "2026-03-02");
  await add("Lunch", "200", "2026-03-31");
  await add("Food", "100", "2026-03-15", { refund: true });
  await add("Transport", "600", "2026-03-20");
  await add("Transport", "70", "2026-04-01");
  const removed = await add("Food", "999", "2026-03-05");
  await call(DELETE, me, `/api/v1/transactions/${removed.id}`, "DELETE", undefined, removed.id);
  // Moving money is neither income nor spending; only its fee is.
  const moved = await call(TRANSFER, me, "/api/v1/transfers", "POST", {
    fromAccountId: bank,
    toAccountId: cash,
    amount: "800",
    feeAmount: "15",
    feeCategoryId: ids.Transport,
    date: "2026-03-12",
  });
  expect(moved.status).toBe(201);
});

describe("a date range report", () => {
  it("totals the range and compares it with the month before", async () => {
    expect(await report(march)).toMatchObject({
      currency: "BDT",
      totals: { income: "5000.00", expense: "1015.00", saved: "3985.00", savingsRate: 80 },
      previous: {
        from: "2026-02-01",
        to: "2026-02-28",
        income: "4000.00",
        expense: "500.00",
        savingsRate: 88,
      },
      otherCurrencies: [],
    });
  });

  it("breaks spending down with subcategories inside their parent", async () => {
    const { expense, income } = await report(march);
    expect(expense).toEqual([
      expect.objectContaining({ name: "Transport", amount: "615.00", share: 60 }),
      expect.objectContaining({
        name: "Food",
        amount: "400.00",
        share: 39,
        subcategories: [{ categoryId: ids.Lunch, name: "Lunch", amount: "200.00" }],
      }),
    ]);
    expect(income).toEqual([expect.objectContaining({ name: "Salary", amount: "5000.00" })]);
  });

  it("matches the transactions behind every category line", async () => {
    const { expense, income } = await report(march);
    for (const line of [...expense, ...income]) {
      const { items } = (
        await call(ACTIVITY, me, `/api/v1/activity${march}&categoryId=${line.categoryId}`)
      ).body;
      const total = items.reduce(
        (
          sum: number,
          item: { type: string; amount: string; feeAmount?: string; refund?: boolean },
        ) =>
          sum +
          (item.type === "transfer"
            ? +item.feeAmount!
            : (item.refund ? -1 : 1) * Math.abs(+item.amount)),
        0,
      );
      expect(total, line.name).toBe(+line.amount);
    }
  });

  it("charts days for a month and months for longer, with net worth alongside", async () => {
    const month = await report(march);
    expect(month.timeline.granularity).toBe("day");
    expect(month.timeline.points).toHaveLength(31);
    expect(month.netWorth[0]).toEqual({ date: "2026-03-01", amount: "10500.00" });
    expect(month.netWorth.at(-1)).toEqual({ date: "2026-03-31", amount: "9485.00" });

    const quarter = await report("?from=2026-01-01&to=2026-03-31");
    expect(quarter.timeline).toMatchObject({ granularity: "month" });
    expect(quarter.timeline.points.map((p: { expense: string }) => p.expense)).toEqual([
      "0.00",
      "500.00",
      "1015.00",
    ]);
  });

  it("defaults to this month so far", async () => {
    const today = todayIn("Asia/Dhaka");
    expect(await report()).toMatchObject({ from: `${today.slice(0, 7)}-01`, to: today });
  });

  it("refuses bad ranges and shows nobody else's money", async () => {
    for (const query of [
      "?from=soon",
      "?from=2026-04-01&to=2026-03-01",
      "?from=2000-01-01&to=2026-01-01",
      "?month=2026-03",
    ]) {
      expect((await call(GET, me, `/api/v1/reports/period${query}`)).status, query).toBe(422);
    }
    expect((await GET(request("/api/v1/reports/period"), ctx(""))).status).toBe(401);
    expect(await report(march, other)).toMatchObject({
      totals: { income: "0.00", expense: "0.00", savingsRate: null },
      expense: [],
      netWorth: [],
    });
  });
});
