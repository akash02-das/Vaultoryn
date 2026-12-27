/**
 * The rate table is shared by every test file, so this one keeps to Swiss francs, baht and
 * yen: other files rely on there being no rate for the taka.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { POST as ADD_ACCOUNT } from "@/app/api/v1/accounts/route";
import { GET as SUMMARY } from "@/app/api/v1/accounts/summary/route";
import { GET as CATEGORIES } from "@/app/api/v1/categories/route";
import * as one from "@/app/api/v1/rates/own/[id]/route";
import * as own from "@/app/api/v1/rates/own/route";
import { POST as REFRESH } from "@/app/api/v1/rates/refresh/route";
import { GET as RATES } from "@/app/api/v1/rates/route";
import { GET as OVERVIEW } from "@/app/api/v1/reports/overview/route";
import { POST as ADD } from "@/app/api/v1/transactions/route";
import { PATCH as VAULT } from "@/app/api/v1/vault/route";
import { todayIn } from "@/lib/dates";
import { db } from "@/lib/db";
import { exchangeRates } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { ctx, person, request, type Person } from "./helpers";

const today = todayIn("Asia/Dhaka");
const ago = (days: number) =>
  new Date(Date.parse(`${today}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);

let me: Person;
let other: Person;
let food: string;
let baht: string;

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

const summary = async (who = me) => (await call(SUMMARY, who, "/api/v1/accounts/summary")).body;
const overview = async () => (await call(OVERVIEW, me, "/api/v1/reports/overview")).body;
const rateOf = async (currency: string, query = "") =>
  (await call(RATES, me, `/api/v1/rates${query}`)).body.rates.find(
    (r: { currency: string }) => r.currency === currency,
  );
const setOwn = (body: object, who = me) => call(own.PUT, who, "/api/v1/rates/own", "PUT", body);
const open = async (name: string, currency: string, openingBalance: string) =>
  (
    await call(ADD_ACCOUNT, me, "/api/v1/accounts", "POST", {
      name,
      type: "bank",
      currency,
      openingBalance,
      openingDate: ago(40),
    })
  ).body;

beforeAll(async () => {
  me = await person("rates-owner@example.com");
  other = await person("rates-other@example.com");
  await call(VAULT, me, "/api/v1/vault", "PATCH", { baseCurrency: "CHF" });
  await open("Francs", "CHF", "100");
  baht = (await open("Baht", "THB", "1000")).id;
  const { categories } = (await call(CATEGORIES, me, "/api/v1/categories")).body;
  food = categories.find((c: { name: string }) => c.name === "Food").id;
  for (const [amount, daysAgo] of [
    ["100", 20],
    ["100", 0],
  ] as const) {
    const spent = await call(ADD, me, "/api/v1/transactions", "POST", {
      type: "expense",
      accountId: baht,
      categoryId: food,
      amount,
      date: ago(daysAgo),
    });
    expect(spent.status).toBe(201);
  }
});

describe("before any rate is known", () => {
  it("leaves the money out and says so, without altering it", async () => {
    expect(await summary()).toMatchObject({
      baseCurrency: "CHF",
      netWorth: "100.00",
      complete: false,
      converted: [],
      otherCurrencies: [{ currency: "THB", balance: "800.00" }],
    });
    expect((await overview()).otherCurrencies).toEqual(["THB"]);
    expect(await rateOf("THB")).toMatchObject({ rate: null, rateDate: null, stale: false });
  });
});

describe("with published rates", () => {
  beforeAll(async () => {
    // Per dollar. A baht cost 0.02 francs forty days ago and 0.025 from ten days ago.
    const row = (currency: string, daysAgo: number, perUsd: string) => ({
      currency,
      date: ago(daysAgo),
      perUsd,
      source: "frankfurter",
    });
    await db
      .insert(exchangeRates)
      .values([
        row("CHF", 41, "0.8"),
        row("THB", 41, "40"),
        row("CHF", 10, "0.8"),
        row("THB", 10, "32"),
      ]);
  });

  it("converts today's balances at the latest rate and shows which", async () => {
    const figures = await summary();
    expect(figures).toMatchObject({
      netWorth: "120.00",
      assets: "120.00",
      complete: true,
      otherCurrencies: [],
    });
    expect(figures.converted).toEqual([
      expect.objectContaining({
        accountId: baht,
        currency: "THB",
        balance: "800.00",
        balanceInBase: "20.00",
        rate: "0.025",
        rateDate: ago(10),
        stale: true,
      }),
    ]);
  });

  it("values past spending at the rate of its own day", async () => {
    const report = await overview();
    const spent = report.months.reduce(
      (sum: number, m: { expense: string }) => sum + +m.expense,
      0,
    );
    // 100 baht at 0.02 twenty days ago, and 100 at 0.025 today.
    expect(spent).toBeCloseTo(4.5);
    const on = (days: number) =>
      report.netWorth.find((p: { date: string }) => p.date === ago(days)).amount;
    expect(on(30)).toBe("120.00"); // 100 francs + 1000 baht at 0.02
    expect(on(11)).toBe("118.00"); // 900 baht at 0.02
    expect(on(0)).toBe("120.00"); // 800 baht at 0.025
    expect(report.otherCurrencies).toEqual([]);
  });

  it("answers for a past day", async () => {
    expect(await rateOf("THB", `?date=${ago(20)}`)).toMatchObject({
      rate: "0.02",
      rateDate: ago(41),
      source: "frankfurter",
    });
    expect((await call(RATES, me, "/api/v1/rates?date=soon")).status).toBe(422);
  });

  it("follows a change of base currency without touching stored amounts", async () => {
    await call(VAULT, me, "/api/v1/vault", "PATCH", { baseCurrency: "THB" });
    expect(await summary()).toMatchObject({ baseCurrency: "THB", netWorth: "4800.00" });
    await call(VAULT, me, "/api/v1/vault", "PATCH", { baseCurrency: "CHF" });
    expect(await summary()).toMatchObject({ netWorth: "120.00" });
  });
});

describe("own rates", () => {
  let id: string;

  it("replaces the published rate from its date on, and only for this vault", async () => {
    const set = await setOwn({ currency: "THB", rate: "0.03", date: ago(5) });
    expect(set.status).toBe(200);
    expect(set.body).toMatchObject({ baseCurrency: "CHF", rate: "0.03", date: ago(5) });
    id = set.body.id;

    expect(await rateOf("THB")).toMatchObject({ rate: "0.03", source: "manual", stale: false });
    expect(await rateOf("THB", `?date=${ago(6)}`)).toMatchObject({ rate: "0.025" });
    expect((await summary()).netWorth).toBe("124.00");
    expect((await call(own.GET, other, "/api/v1/rates/own")).body.rates).toEqual([]);
  });

  it("updates the same day in place", async () => {
    const again = await setOwn({ currency: "THB", rate: "0.035", date: ago(5) });
    expect(again.body.id).toBe(id);
    expect((await call(own.GET, me, "/api/v1/rates/own")).body.rates).toHaveLength(1);
  });

  it("works where nothing is published", async () => {
    await open("Yen", "JPY", "10000");
    expect((await summary()).otherCurrencies).toEqual([{ currency: "JPY", balance: "10000" }]);
    await setOwn({ currency: "JPY", rate: "0.006" });
    expect(await summary()).toMatchObject({ netWorth: "188.00", complete: true });
  });

  it("refuses bad input", async () => {
    for (const body of [
      { currency: "CHF", rate: "1" },
      { currency: "THB", rate: "0" },
      { currency: "THB", rate: "-2" },
      { currency: "THB", rate: "1e3" },
      { currency: "XXX", rate: "1" },
      { currency: "THB", rate: "1", date: ago(-2) },
    ]) {
      expect((await setOwn(body)).status, JSON.stringify(body)).toBe(422);
    }
    const foreign = await own.PUT(
      request("/api/v1/rates/own", {
        method: "PUT",
        cookie: me.cookie,
        origin: "https://evil.example",
        body: { currency: "THB", rate: "1" },
      }),
      ctx(""),
    );
    expect(foreign.status).toBe(403);
    expect((await RATES(request("/api/v1/rates"), ctx(""))).status).toBe(401);
  });

  it("can be removed by its owner only", async () => {
    const path = `/api/v1/rates/own/${id}`;
    expect((await call(one.DELETE, other, path, "DELETE", undefined, id)).status).toBe(404);
    expect((await call(one.DELETE, me, path, "DELETE", undefined, id)).status).toBe(204);
    expect(await rateOf("THB")).toMatchObject({ rate: "0.025", source: "frankfurter" });
  });
});

describe("downloading when needed", () => {
  afterEach(() => {
    env.RATES_FETCH = "false";
    vi.unstubAllGlobals();
  });

  it("fetches once for requests arriving together, sending only currencies and dates", async () => {
    env.RATES_FETCH = "true";
    const fetch = vi.fn(async (url: string) => {
      void url;
      return Response.json([{ date: today, quote: "THB", rate: 32 }]);
    });
    vi.stubGlobal("fetch", fetch);

    await Promise.all([summary(), overview()]);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(String(fetch.mock.calls[0]![0])).not.toMatch(/rates-owner|[0-9a-f]{8}-[0-9a-f]{4}/);
    expect(await rateOf("THB")).toMatchObject({ rateDate: ago(10) }); // the franc's is older

    const asked = await call(REFRESH, me, "/api/v1/rates/refresh", "POST");
    expect(asked.body.updated).toBe(1);
  });

  it("carries on when no source answers", async () => {
    env.RATES_FETCH = "true";
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
    expect((await call(REFRESH, me, "/api/v1/rates/refresh", "POST")).body).toEqual({ updated: 0 });
    expect((await summary()).complete).toBe(true);
  });
});
