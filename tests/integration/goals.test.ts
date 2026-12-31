import { beforeAll, describe, expect, it } from "vitest";
import { DELETE as DROP_ACCOUNT } from "@/app/api/v1/accounts/[id]/route";
import { POST as ADD_ACCOUNT } from "@/app/api/v1/accounts/route";
import { DELETE as DROP_CONTRIBUTION } from "@/app/api/v1/goals/[id]/contributions/[contributionId]/route";
import { POST as CONTRIBUTE } from "@/app/api/v1/goals/[id]/contributions/route";
import { POST as ARCHIVE } from "@/app/api/v1/goals/[id]/archive/route";
import { POST as RESTORE } from "@/app/api/v1/goals/[id]/restore/route";
import * as one from "@/app/api/v1/goals/[id]/route";
import * as list from "@/app/api/v1/goals/route";
import { PUT as SET_RATE } from "@/app/api/v1/rates/own/route";
import { POST as TRANSFER } from "@/app/api/v1/transfers/route";
import { goalContributions, goals } from "@/lib/db/schema";
import { withVault } from "@/lib/db/tenant";
import { todayIn } from "@/lib/dates";
import { monthsLeft } from "@/modules/goals/plan";
import { addDays } from "@/modules/reports/ranges";
import { ctx, person, request, type Person } from "./helpers";

const today = todayIn("Asia/Dhaka");
const nextYear = `${Number(today.slice(0, 4)) + 1}-12-31`;
const months = monthsLeft(today, nextYear, 1);
const lastMonth = addDays(`${today.slice(0, 7)}-01`, -1);

let me: Person;
let other: Person;
let bank: string;
let savings: string;
let dollars: string;
let card: string;

type Route = (request: Request, context: ReturnType<typeof ctx>) => Promise<Response>;

async function call(
  route: Route,
  who: Person,
  path: string,
  method = "GET",
  body?: object,
  params: Record<string, string> = {},
) {
  const context = { params: Promise.resolve(params) } as ReturnType<typeof ctx>;
  const response = await route(request(path, { method, cookie: who.cookie, body }), context);
  return { status: response.status, body: response.status === 204 ? null : await response.json() };
}

const open = async (name: string, extra: object = {}) =>
  (
    await call(ADD_ACCOUNT, me, "/api/v1/accounts", "POST", {
      name,
      type: "bank",
      currency: "BDT",
      openingBalance: "20000",
      openingDate: "2025-01-01",
      ...extra,
    })
  ).body.id as string;

const goal = (changes: object = {}) => ({
  name: "Laptop",
  targetAmount: "120000",
  currency: "BDT",
  targetDate: nextYear,
  ...changes,
});
const add = (changes: object = {}, who = me) =>
  call(list.POST, who, "/api/v1/goals", "POST", goal(changes));
const added = async (changes: object = {}) => {
  const result = await add(changes);
  expect(result.body.error).toBeUndefined();
  return result.body.id as string;
};
const read = async (id: string, who = me) =>
  call(one.GET, who, `/api/v1/goals/${id}`, "GET", undefined, { id });
const replace = (id: string, changes: object, who = me) =>
  call(one.PUT, who, `/api/v1/goals/${id}`, "PUT", goal(changes), { id });
const remove = (id: string, who = me) =>
  call(one.DELETE, who, `/api/v1/goals/${id}`, "DELETE", undefined, { id });
const act = (route: Route, id: string, who = me) =>
  call(route, who, `/api/v1/goals/${id}/x`, "POST", undefined, { id });
const put = (id: string, amount: string, extra: object = {}, who = me) =>
  call(CONTRIBUTE, who, `/api/v1/goals/${id}/contributions`, "POST", { amount, ...extra }, { id });
const drop = (id: string, contributionId: string, who = me) =>
  call(DROP_CONTRIBUTION, who, `/api/v1/goals/${id}/x`, "DELETE", undefined, {
    id,
    contributionId,
  });
const all = async (who = me, query = "") =>
  (await call(list.GET, who, `/api/v1/goals${query}`)).body;

beforeAll(async () => {
  me = await person("goals-owner@example.com");
  other = await person("goals-other@example.com");
  bank = await open("Bank");
  savings = await open("Savings pot", { type: "savings" });
  dollars = await open("Dollars", { currency: "USD", openingBalance: "100" });
  card = await open("Card", { type: "credit_card", openingBalance: "-500" });
});

describe("goals with contributions", () => {
  let id: string;

  it("works out what to set aside each month", async () => {
    id = await added();
    const { body } = await read(id);
    expect(body).toMatchObject({
      saved: "0.00",
      remaining: "120000.00",
      monthsLeft: months,
      status: "active",
      contributions: [],
    });
    expect(Number(body.monthly)).toBeCloseTo(120000 / months, 0);
  });

  it("adds up what is put by and taken back", async () => {
    await put(id, "24,000", { date: lastMonth });
    const result = await put(id, "6000", { notes: "Bonus" });
    expect(result.status).toBe(201);
    expect(result.body).toMatchObject({
      saved: "30000.00",
      percent: 25,
      addedThisMonth: "6000.00",
    });
    expect(result.body.contributions[0]).toMatchObject({ amount: "6000.00", notes: "Bonus" });
    expect((await put(id, "-1000")).body.saved).toBe("29000.00");
  });

  it("never lets the saved amount fall below nothing", async () => {
    expect((await put(id, "-50000")).body.error.fields.amount).toContain("more than");
    const { contributions } = (await read(id)).body;
    const big = contributions.find((c: { amount: string }) => c.amount === "24000.00");
    await put(id, "-20000");
    expect((await drop(id, big.id)).status).toBe(422);
    expect((await read(id)).body.saved).toBe("9000.00");
  });

  it("records a repeated submission once", async () => {
    const idempotencyKey = crypto.randomUUID();
    const before = (await read(id)).body.contributions.length;
    await Promise.all([1, 2, 3].map(() => put(id, "100", { idempotencyKey })));
    expect((await read(id)).body.contributions).toHaveLength(before + 1);
    expect((await put(id, "200", { idempotencyKey })).body.error.code).toBe(
      "IDEMPOTENCY_KEY_REUSED",
    );
  });

  it("removes a mistake", async () => {
    const [latest] = (await read(id)).body.contributions;
    const before = (await read(id)).body.saved;
    expect((await drop(id, latest.id)).status).toBe(204);
    expect(Number((await read(id)).body.saved)).toBe(Number(before) - Number(latest.amount));
    expect((await drop(id, latest.id)).body.error.code).toBe("CONTRIBUTION_NOT_FOUND");
  });

  it("cannot change currency or take an account once it has contributions", async () => {
    const currency = await replace(id, { currency: "USD" });
    expect(currency.body.error.fields.currency).toBeDefined();
    const linked = await replace(id, { accountId: savings });
    expect(linked.body.error.fields.accountId).toBeDefined();
    expect((await replace(id, { name: "Work laptop" })).body.name).toBe("Work laptop");
    expect((await remove(id)).status).toBe(204);
    expect((await read(id)).status).toBe(404);
  });
});

describe("goals that follow an account", () => {
  it("counts the balance, and money moved in this month", async () => {
    const id = await added({ accountId: savings, targetAmount: "100000" });
    expect((await read(id)).body).toMatchObject({ saved: "20000.00", addedThisMonth: "0.00" });
    await call(TRANSFER, me, "/api/v1/transfers", "POST", {
      fromAccountId: bank,
      toAccountId: savings,
      amount: "5000",
    });
    expect((await read(id)).body).toMatchObject({
      saved: "25000.00",
      addedThisMonth: "5000.00",
      percent: 25,
    });
    expect((await put(id, "100")).body.error.code).toBe("GOAL_FOLLOWS_ACCOUNT");

    const second = await add({ accountId: savings });
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe("ACCOUNT_HAS_GOAL");
    const dropped = await call(
      DROP_ACCOUNT,
      me,
      `/api/v1/accounts/${savings}`,
      "DELETE",
      undefined,
      { id: savings },
    );
    expect(dropped.body.error.code).toBe("ACCOUNT_IN_USE");

    // Once archived, the account is free for another goal, and cannot have two again.
    expect((await act(ARCHIVE, id)).body.archived).toBe(true);
    const next = await added({ accountId: savings });
    expect((await act(RESTORE, id)).body.error.code).toBe("ACCOUNT_HAS_GOAL");
    expect((await all()).goals.map((g: { id: string }) => g.id)).not.toContain(id);
    expect((await all(me, "?includeArchived=true")).goals).toHaveLength(2);
    await remove(id);
    await remove(next);
  });

  it("converts another currency at today's rate, and says when it cannot", async () => {
    const id = await added({ accountId: dollars });
    const unknown = await all();
    expect(unknown.goals[0]).toMatchObject({ saved: null, status: null, monthly: null });
    expect(unknown.missingCurrencies).toEqual(["USD"]);
    await call(SET_RATE, me, "/api/v1/rates/own", "PUT", { currency: "USD", rate: "120" });
    expect((await read(id)).body).toMatchObject({ saved: "12000.00", addedThisMonth: "0.00" });
    await remove(id);
  });

  it("adds up the monthly figures in the base currency", async () => {
    await added({ targetAmount: "1200", targetDate: today });
    await added({ currency: "USD", targetAmount: "10", targetDate: today });
    await added({ name: "Rainy day", targetDate: null });
    const result = await all();
    expect(result.totals).toEqual({
      currency: "BDT",
      monthly: "2400.00",
      stillThisMonth: "2400.00",
    });
    expect(result.goals.at(-1).name).toBe("Rainy day");
    for (const g of result.goals) await remove(g.id);
  });
});

describe("validation", () => {
  it("rejects what does not make sense", async () => {
    const cases: [object, string][] = [
      [{ name: " " }, "name"],
      [{ targetAmount: "0" }, "targetAmount"],
      [{ targetAmount: "1.234" }, "targetAmount"],
      [{ targetDate: addDays(today, -1) }, "targetDate"],
      [{ accountId: card }, "accountId"],
      [{ currency: "XXX" }, "currency"],
    ];
    for (const [changes, field] of cases) {
      const result = await add(changes);
      expect(result.status, field).toBe(422);
      expect(result.body.error.fields, field).toHaveProperty(field);
    }
    const id = await added();
    expect((await put(id, "0")).body.error.fields.amount).toBeDefined();
    const future = await put(id, "5", { date: addDays(today, 1) });
    expect(future.body.error.fields.date).toBeDefined();
    await remove(id);
  });
});

describe("another person's goals", () => {
  it("are invisible and cannot be changed or used", async () => {
    const id = await added();
    const { contributions } = (await put(id, "500")).body;
    expect((await all(other)).goals).toEqual([]);
    const attempts = [
      read(id, other),
      replace(id, {}, other),
      remove(id, other),
      act(ARCHIVE, id, other),
      act(RESTORE, id, other),
      put(id, "1", {}, other),
      drop(id, contributions[0].id, other),
    ];
    for (const result of await Promise.all(attempts)) expect(result.status).toBe(404);
    const borrowed = await add({ accountId: bank }, other);
    expect(borrowed.body.error.fields.accountId).toBe("That account does not exist");
    const rows = await withVault(other.id, async (tx) => [
      ...(await tx.select().from(goals)),
      ...(await tx.select().from(goalContributions)),
    ]);
    expect(rows).toEqual([]);
    expect((await read(id)).body.saved).toBe("500.00");
    await remove(id);
  });
});
