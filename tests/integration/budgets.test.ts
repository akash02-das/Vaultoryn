import { beforeAll, describe, expect, it } from "vitest";
import { POST as ADD_ACCOUNT } from "@/app/api/v1/accounts/route";
import * as one from "@/app/api/v1/budgets/[id]/route";
import { POST as COPY } from "@/app/api/v1/budgets/copy/route";
import * as list from "@/app/api/v1/budgets/route";
import * as category from "@/app/api/v1/categories/[id]/route";
import { POST as ARCHIVE } from "@/app/api/v1/categories/[id]/archive/route";
import { GET as CATEGORIES, POST as ADD_CATEGORY } from "@/app/api/v1/categories/route";
import { PUT as SET_RATE } from "@/app/api/v1/rates/own/route";
import { DELETE } from "@/app/api/v1/transactions/[id]/route";
import { POST as ADD } from "@/app/api/v1/transactions/route";
import { PATCH as VAULT } from "@/app/api/v1/vault/route";
import { todayIn } from "@/lib/dates";
import { monthOf, periodOf, shiftMonth } from "@/modules/budgets/periods";
import { ctx, person, request, type Person } from "./helpers";

const today = todayIn("Asia/Dhaka");
const now = monthOf(today, 1);
const last = shiftMonth(now, -1);
const before = shiftMonth(now, -2);

let me: Person;
let other: Person;
let taka: string;
let dollars: string;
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

const month = async (value?: string, who = me) =>
  (await call(list.GET, who, `/api/v1/budgets${value ? `?month=${value}` : ""}`)).body;
const line = async (name: string, value?: string) =>
  (await month(value)).budgets.find((b: { name: string }) => b.name === name);
const set = (name: string, amount: string, extra: object = {}, who = me) =>
  call(list.PUT, who, "/api/v1/budgets", "PUT", { categoryId: ids[name], amount, ...extra });

async function spend(name: string, amount: string, date = today, extra: object = {}) {
  const result = await call(ADD, me, "/api/v1/transactions", "POST", {
    type: "expense",
    accountId: taka,
    categoryId: ids[name],
    amount,
    date,
    ...extra,
  });
  expect(result.status).toBe(201);
  return result.body;
}

beforeAll(async () => {
  me = await person("budget-owner@example.com");
  other = await person("budget-other@example.com");
  const open = async (name: string, currency: string) =>
    (
      await call(ADD_ACCOUNT, me, "/api/v1/accounts", "POST", {
        name,
        type: "bank",
        currency,
        openingBalance: "100000",
        openingDate: "2026-01-01",
      })
    ).body.id as string;
  taka = await open("Taka", "BDT");
  dollars = await open("Dollars", "USD");
  const { categories } = (await call(CATEGORIES, me, "/api/v1/categories")).body;
  for (const c of categories) ids[c.name] = c.id;
  const sub = await call(ADD_CATEGORY, me, "/api/v1/categories", "POST", {
    name: "Lunch",
    kind: "expense",
    parentId: ids.Food,
  });
  ids.Lunch = sub.body.id;
});

describe("a month's budgets", () => {
  it("starts empty, with the period and days", async () => {
    const result = await month();
    expect(result).toMatchObject({
      month: now,
      currency: "BDT",
      budgets: [],
      totals: { limit: "0.00", spent: "0.00", remaining: "0.00" },
      period: { ...periodOf(now, 1), state: "current" },
    });
    expect((await month(shiftMonth(now, 1))).period.state).toBe("upcoming");
    expect((await month(last)).period).toMatchObject({ state: "past", daysLeft: 0 });
  });

  it("counts subcategories and refunds, and ignores deleted spending and income", async () => {
    expect((await set("Food", "1,000")).status).toBe(200);
    await set("Lunch", "200");
    await spend("Food", "500");
    await spend("Lunch", "300");
    await spend("Food", "100", today, { refund: true });
    await spend("Transport", "40");
    const removed = await spend("Food", "999");
    await call(DELETE, me, `/api/v1/transactions/${removed.id}`, "DELETE", undefined, removed.id);

    expect(await line("Food")).toMatchObject({
      limit: "1000.00",
      spent: "700.00",
      remaining: "300.00",
      percent: 70,
      status: "ok",
    });
    expect(await line("Lunch")).toMatchObject({
      spent: "300.00",
      remaining: "-100.00",
      status: "over",
    });
    // Lunch is inside Food, so it is not added a second time.
    expect((await month()).totals).toMatchObject({
      limit: "1000.00",
      spent: "700.00",
      remaining: "300.00",
      unbudgetedSpent: "40.00",
    });
  });

  it("flags a budget from eighty per cent, and replaces a limit set again", async () => {
    const first = (await set("Food", "875")).body;
    expect(await line("Food")).toMatchObject({ percent: 80, status: "near" });
    expect((await set("Food", "700")).body.id).toBe(first.id);
    expect(await line("Food")).toMatchObject({ remaining: "0.00", status: "near" });
  });

  it("converts spending in another currency, or says it cannot", async () => {
    await set("Shopping", "1000");
    await spend("Shopping", "2", today, { accountId: dollars });
    expect((await month()).missingCurrencies).toEqual(["USD"]);
    await call(SET_RATE, me, "/api/v1/rates/own", "PUT", { currency: "USD", rate: "120" });
    expect((await month()).missingCurrencies).toEqual([]);
    expect(await line("Shopping")).toMatchObject({ spent: "240.00" });
  });
});

describe("rollover and copying", () => {
  it("copies last month, leaving what is already set", async () => {
    await set("Health", "100", { month: before, rollover: true });
    await set("Health", "100", { month: last, rollover: true });
    await spend("Health", "30", `${before}-10`);
    await spend("Health", "150", `${last}-10`);

    const copied = await call(COPY, me, "/api/v1/budgets/copy", "POST", {});
    expect(copied.body).toEqual({ month: now, copied: 1 });
    expect((await call(COPY, me, "/api/v1/budgets/copy", "POST", {})).body.copied).toBe(0);
  });

  it("carries unused money forward through unbroken months", async () => {
    // 70 left two months ago; last month had 170 and used 150.
    expect(await line("Health", last)).toMatchObject({ carried: "70.00", remaining: "20.00" });
    expect(await line("Health")).toMatchObject({
      limit: "100.00",
      carried: "20.00",
      remaining: "120.00",
    });
  });

  it("does not carry overspending, or anything without rollover", async () => {
    await spend("Health", "500", `${last}-11`);
    expect(await line("Health")).toMatchObject({ carried: "0.00" });
    await set("Health", "100", { rollover: false });
    await set("Health", "900", { month: last });
    expect(await line("Health")).toMatchObject({ carried: "0.00", rollover: false });
    // Omitting rollover keeps it as it was.
    expect((await set("Health", "100", { month: last })).body.rollover).toBe(true);
  });
});

describe("month start day and base currency", () => {
  it("moves the period to start on the chosen day", async () => {
    const day = Math.min(Number(today.slice(8)) + 1, 28);
    const changed = await call(VAULT, me, "/api/v1/vault", "PATCH", { monthStartDay: day });
    expect(changed.body.monthStartDay).toBe(day);
    const result = await month();
    expect(result.month).toBe(monthOf(today, day));
    expect(result.period).toMatchObject(periodOf(monthOf(today, day), day));
    for (const bad of [0, 29, 1.5]) {
      expect((await call(VAULT, me, "/api/v1/vault", "PATCH", { monthStartDay: bad })).status).toBe(
        422,
      );
    }
    await call(VAULT, me, "/api/v1/vault", "PATCH", { monthStartDay: 1 });
  });

  it("shows a limit converted after the base currency changes, without altering it", async () => {
    await call(VAULT, me, "/api/v1/vault", "PATCH", { baseCurrency: "USD" });
    // No rate from taka to dollars yet.
    expect(await line("Food")).toMatchObject({ limit: null, status: null, amount: "700.00" });
    await call(SET_RATE, me, "/api/v1/rates/own", "PUT", { currency: "BDT", rate: "0.01" });
    expect(await line("Food")).toMatchObject({ limit: "7.00", amount: "700.00", currency: "BDT" });
    await call(VAULT, me, "/api/v1/vault", "PATCH", { baseCurrency: "BDT" });
  });
});

describe("rules and privacy", () => {
  it("refuses bad input", async () => {
    for (const [name, amount, extra] of [
      ["Food", "0", {}],
      ["Food", "-5", {}],
      ["Food", "1.234", {}],
      ["Salary", "5", {}],
      ["Food", "5", { month: "2027-13" }],
      ["Nothing", "5", {}],
    ] as const) {
      expect((await set(name, amount, extra)).status, `${name} ${amount}`).toBe(422);
    }
    expect((await call(list.GET, me, "/api/v1/budgets?month=soon")).status).toBe(422);
    expect((await list.GET(request("/api/v1/budgets"), ctx(""))).status).toBe(401);
    const foreign = await list.PUT(
      request("/api/v1/budgets", {
        method: "PUT",
        cookie: me.cookie,
        origin: "https://evil.example",
        body: { categoryId: ids.Food, amount: "1" },
      }),
      ctx(""),
    );
    expect(foreign.status).toBe(403);
  });

  it("keeps budgets to their owner", async () => {
    const food = await line("Food");
    expect((await month(undefined, other)).budgets).toEqual([]);
    expect((await set("Food", "1", {}, other)).status).toBe(422);
    const path = `/api/v1/budgets/${food.id}`;
    expect((await call(one.DELETE, other, path, "DELETE", undefined, food.id)).status).toBe(404);
    expect((await call(one.DELETE, me, path, "DELETE", undefined, food.id)).status).toBe(204);
    expect(await line("Food")).toBeUndefined();
  });

  it("does not budget or copy an archived category, and goes when its category does", async () => {
    await set("Education", "50", { month: last });
    await set("Family", "50", { month: last });
    const archive = `/api/v1/categories/${ids.Education}/archive`;
    await call(ARCHIVE, me, archive, "POST", undefined, ids.Education);
    expect((await set("Education", "60")).status).toBe(422);
    // The one it already has can still be corrected.
    expect((await set("Education", "60", { month: last })).status).toBe(200);
    await call(COPY, me, "/api/v1/budgets/copy", "POST", {});
    expect(await line("Education")).toBeUndefined();
    expect(await line("Family")).toMatchObject({ limit: "50.00" });

    const path = `/api/v1/categories/${ids.Family}`;
    const gone = await call(category.DELETE, me, path, "DELETE", undefined, ids.Family);
    expect(gone.status).toBe(204);
    expect(await line("Family")).toBeUndefined();
  });
});
