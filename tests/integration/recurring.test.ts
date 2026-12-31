import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { DELETE as DROP_ACCOUNT } from "@/app/api/v1/accounts/[id]/route";
import { POST as ARCHIVE } from "@/app/api/v1/accounts/[id]/archive/route";
import { POST as UNARCHIVE } from "@/app/api/v1/accounts/[id]/restore/route";
import { GET as ACCOUNTS, POST as ADD_ACCOUNT } from "@/app/api/v1/accounts/route";
import { DELETE as DROP_CATEGORY } from "@/app/api/v1/categories/[id]/route";
import { GET as CATEGORIES } from "@/app/api/v1/categories/route";
import * as one from "@/app/api/v1/recurring/[id]/route";
import { POST as CONFIRM } from "@/app/api/v1/recurring/[id]/confirm/route";
import { POST as REOPEN } from "@/app/api/v1/recurring/[id]/reopen/route";
import { POST as SKIP } from "@/app/api/v1/recurring/[id]/skip/route";
import * as list from "@/app/api/v1/recurring/route";
import { POST as RUN } from "@/app/api/v1/recurring/run/route";
import { GET as UPCOMING } from "@/app/api/v1/recurring/upcoming/route";
import { DELETE as DROP_TRANSACTION } from "@/app/api/v1/transactions/[id]/route";
import { GET as TRANSACTIONS } from "@/app/api/v1/transactions/route";
import { GET as TRANSFERS } from "@/app/api/v1/transfers/route";
import { todayIn } from "@/lib/dates";
import { withVault } from "@/lib/db/tenant";
import { recurringOccurrences, recurringRules, transactions } from "@/lib/db/schema";
import { runAllRecurring } from "@/modules/recurring/job";
import { dueDates } from "@/modules/recurring/schedule";
import { addDays } from "@/modules/reports/ranges";
import { ctx, person, request, type Person } from "./helpers";

const today = todayIn("Asia/Dhaka");
const weekAgo = addDays(today, -7);
const nextWeek = addDays(today, 7);

let me: Person;
let other: Person;
let bank: string;
let wallet: string;
let dollars: string;
const ids: Record<string, string> = {};

async function call(
  route: (request: Request, context: ReturnType<typeof ctx>) => Promise<Response>,
  who: Person,
  path: string,
  method = "GET",
  body?: object,
  id = "",
) {
  const response = await route(request(path, { method, cookie: who.cookie, body }), ctx(id));
  return { status: response.status, body: response.status === 204 ? null : await response.json() };
}

const open = async (name: string, currency = "BDT", who = me) =>
  (
    await call(ADD_ACCOUNT, who, "/api/v1/accounts", "POST", {
      name,
      type: "bank",
      currency,
      openingBalance: "100000",
      openingDate: "2025-01-01",
    })
  ).body.id as string;

const rule = (changes: object = {}) => ({
  name: "Rent",
  type: "expense",
  accountId: bank,
  categoryId: ids["House rent"],
  amount: "25000",
  frequency: "weekly",
  startDate: weekAgo,
  ...changes,
});
const add = (changes: object = {}, who = me) =>
  call(list.POST, who, "/api/v1/recurring", "POST", rule(changes));
const added = async (changes: object = {}) => {
  const result = await add(changes);
  expect(result.body.error).toBeUndefined();
  return result.body.id as string;
};
const read = async (id: string) =>
  (await call(one.GET, me, `/api/v1/recurring/${id}`, "GET", undefined, id)).body;
const replace = (id: string, changes: object, who = me) =>
  call(one.PUT, who, `/api/v1/recurring/${id}`, "PUT", rule(changes), id);
const remove = (id: string, who = me) =>
  call(one.DELETE, who, `/api/v1/recurring/${id}`, "DELETE", undefined, id);
const act = (route: typeof CONFIRM, id: string, body: object, who = me) =>
  call(route, who, `/api/v1/recurring/${id}/x`, "POST", body, id);
const run = async () => (await call(RUN, me, "/api/v1/recurring/run", "POST")).body;
const upcoming = async (who = me, days = 30) =>
  (await call(UPCOMING, who, `/api/v1/recurring/upcoming?days=${days}`)).body;
const spent = async (payee: string) =>
  (await call(TRANSACTIONS, me, "/api/v1/transactions?limit=100")).body.transactions.filter(
    (t: { payee: string }) => t.payee === payee,
  );

beforeAll(async () => {
  me = await person("recurring-owner@example.com");
  other = await person("recurring-other@example.com");
  bank = await open("Bank");
  wallet = await open("Wallet");
  dollars = await open("Dollars", "USD");
  const { categories } = (await call(CATEGORIES, me, "/api/v1/categories")).body;
  for (const c of categories) ids[c.name] = c.id;
});

describe("manual rules", () => {
  let id: string;

  it("waits for confirmation once due, and lists what is coming", async () => {
    id = await added({ payee: "Landlord" });
    const found = await upcoming();
    expect(found.due.map((d: { dueDate: string }) => d.dueDate)).toEqual([weekAgo, today]);
    expect(found.due[0]).toMatchObject({ name: "Rent", amount: "25000.00", currency: "BDT" });
    expect(found.upcoming[0].dueDate).toBe(nextWeek);
    expect(await spent("Landlord")).toHaveLength(0);
    expect((await read(id)).nextDate).toBe(weekAgo);
  });

  it("records a confirmed one on its due date, with this month's amount", async () => {
    const first = await act(CONFIRM, id, { dueDate: weekAgo, amount: "26000" });
    expect(first.body).toMatchObject({ status: "posted", dueDate: weekAgo });
    expect(await spent("Landlord")).toMatchObject([{ date: weekAgo, amount: "26000.00" }]);
    const again = await act(CONFIRM, id, { dueDate: weekAgo });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe("OCCURRENCE_HANDLED");
    expect((await act(SKIP, id, { dueDate: weekAgo })).status).toBe(409);
  });

  it("records once when confirmed twice at the same moment", async () => {
    const both = await Promise.all([1, 2].map(() => act(CONFIRM, id, { dueDate: today })));
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await spent("Landlord")).toHaveLength(2);
  });

  it("can be paid early, dated today, and is then no longer upcoming", async () => {
    await act(CONFIRM, id, { dueDate: nextWeek });
    expect((await spent("Landlord"))[0].date).toBe(today);
    const found = await upcoming();
    expect(found.upcoming.map((d: { dueDate: string }) => d.dueDate)).not.toContain(nextWeek);
    expect((await read(id)).nextDate).toBe(addDays(today, 14));
  });

  it("refuses dates the rule does not have, or too far ahead", async () => {
    for (const dueDate of [addDays(today, 1), addDays(today, 98)]) {
      const result = await act(CONFIRM, id, { dueDate });
      expect(result.status).toBe(422);
      expect(result.body.error.fields.dueDate).toBeDefined();
    }
    const future = await act(CONFIRM, id, { dueDate: addDays(today, 14), date: nextWeek });
    expect(future.body.error.fields.date).toBeDefined();
  });

  it("skips, and reopens what was skipped or deleted", async () => {
    const dueDate = addDays(today, 14);
    expect((await act(SKIP, id, { dueDate })).body.status).toBe("skipped");
    expect((await act(CONFIRM, id, { dueDate })).status).toBe(409);
    expect((await act(REOPEN, id, { dueDate })).body.status).toBe("pending");

    const paid = (await act(CONFIRM, id, { dueDate })).body;
    expect((await act(REOPEN, id, { dueDate })).status).toBe(409);
    const gone = paid.transactionId;
    await call(DROP_TRANSACTION, me, `/api/v1/transactions/${gone}`, "DELETE", undefined, gone);
    const history = (await read(id)).occurrences;
    expect(history.find((o: { dueDate: string }) => o.dueDate === dueDate)).toMatchObject({
      status: "posted",
      transactionDeleted: true,
    });
    expect((await act(REOPEN, id, { dueDate })).body).toMatchObject({
      status: "pending",
      transactionId: null,
    });
  });

  it("stays recorded when its transaction is removed for good", async () => {
    const dueDate = addDays(today, 21);
    const { transactionId } = (await act(CONFIRM, id, { dueDate })).body;
    await withVault(me.id, (tx) =>
      tx.delete(transactions).where(eq(transactions.id, transactionId)),
    );
    const history = (await read(id)).occurrences;
    expect(history.find((o: { dueDate: string }) => o.dueDate === dueDate)).toMatchObject({
      status: "posted",
      transactionId: null,
      transactionDeleted: true,
    });
  });

  it("keeps the transactions when the rule is deleted", async () => {
    const before = (await spent("Landlord")).length;
    expect((await remove(id)).status).toBe(204);
    expect(await spent("Landlord")).toHaveLength(before);
    expect((await upcoming()).due).toEqual([]);
  });
});

describe("automatic rules", () => {
  it("records everything due once, however often and however many run it", async () => {
    const startDate = addDays(today, -3);
    const id = await added({ frequency: "daily", startDate, payee: "Daily", autoPost: true });
    expect(await spent("Daily")).toHaveLength(4);
    await Promise.all([run(), run(), runAllRecurring(), runAllRecurring()]);
    expect(await run()).toEqual({ posted: 0, pending: 0, failed: 0 });
    expect(await spent("Daily")).toHaveLength(4);
    await remove(id);
  });

  it("catches up on dates that passed while nothing ran", async () => {
    const id = await added({ startDate: today, payee: "Missed", autoPost: true });
    // As if the rule had been made three weeks ago and the app not opened since.
    await withVault(me.id, (tx) =>
      tx
        .update(recurringRules)
        .set({ startDate: addDays(today, -21) })
        .where(eq(recurringRules.id, id)),
    );
    expect(await run()).toMatchObject({ posted: 3 });
    expect(await spent("Missed")).toHaveLength(4);
    await remove(id);
  });

  it("keeps what it cannot record, says why, and retries", async () => {
    const id = await added({ startDate: today, payee: "Blocked", autoPost: true });
    await withVault(me.id, async (tx) => {
      await tx.update(recurringRules).set({ startDate: weekAgo }).where(eq(recurringRules.id, id));
    });
    await call(ARCHIVE, me, `/api/v1/accounts/${bank}/archive`, "POST", undefined, bank);
    expect(await run()).toEqual({ posted: 0, pending: 1, failed: 1 });
    expect((await upcoming()).due).toMatchObject([
      { dueDate: weekAgo, problem: "That account is archived" },
    ]);
    await call(UNARCHIVE, me, `/api/v1/accounts/${bank}/restore`, "POST", undefined, bank);
    expect(await run()).toEqual({ posted: 1, pending: 0, failed: 0 });
    await remove(id);
  });

  it("does not record again what the user reopened", async () => {
    const id = await added({ startDate: today, payee: "Reopened", autoPost: true });
    const [posted] = await spent("Reopened");
    const gone = posted.id;
    await call(DROP_TRANSACTION, me, `/api/v1/transactions/${gone}`, "DELETE", undefined, gone);
    expect(await run()).toMatchObject({ posted: 0 });
    await act(REOPEN, id, { dueDate: today });
    expect(await run()).toEqual({ posted: 0, pending: 1, failed: 0 });
    await remove(id);
  });
});

describe("transfers and income", () => {
  it("records a transfer with a fee", async () => {
    const id = await added({
      name: "Savings",
      type: "transfer",
      toAccountId: wallet,
      categoryId: null,
      amount: "5000",
      feeAmount: "10",
      feeCategoryId: ids.Food,
      autoPost: true,
      startDate: today,
    });
    const { transfers } = (await call(TRANSFERS, me, "/api/v1/transfers")).body;
    expect(transfers).toMatchObject([
      { amount: "5000.00", receivedAmount: "5000.00", feeAmount: "10.00", date: today },
    ]);
    await remove(id);
  });

  it("asks for confirmation between currencies, taking what actually arrived", async () => {
    const changes = {
      type: "transfer",
      accountId: dollars,
      toAccountId: bank,
      categoryId: null,
      amount: "100",
      receivedAmount: "12000",
      startDate: today,
    };
    const auto = await add({ ...changes, autoPost: true });
    expect(auto.body.error.fields.autoPost).toBeDefined();
    const id = await added(changes);
    await act(CONFIRM, id, { dueDate: today, receivedAmount: "12150" });
    const { transfers } = (await call(TRANSFERS, me, "/api/v1/transfers")).body;
    expect(transfers[0]).toMatchObject({ currency: "USD", receivedAmount: "12150.00" });
    await remove(id);
  });

  it("records income into the account", async () => {
    const before = (await call(ACCOUNTS, me, "/api/v1/accounts")).body.accounts.find(
      (a: { id: string }) => a.id === wallet,
    ).balance;
    const id = await added({
      name: "Salary",
      type: "income",
      accountId: wallet,
      categoryId: ids.Salary,
      amount: "1000",
      startDate: today,
      autoPost: true,
    });
    const after = (await call(ACCOUNTS, me, "/api/v1/accounts")).body.accounts.find(
      (a: { id: string }) => a.id === wallet,
    ).balance;
    expect(Number(after) - Number(before)).toBe(1000);
    await remove(id);
  });
});

describe("changing a rule", () => {
  it("applies new details to what is waiting, and guards a new schedule", async () => {
    const id = await added({ startDate: today });
    const changed = await replace(id, { startDate: today, amount: "30000" });
    expect(changed.body.amount).toBe("30000.00");
    expect((await upcoming()).due[0].amount).toBe("30000.00");

    const overlapping = await replace(id, { startDate: today, frequency: "monthly" });
    expect(overlapping.body.error.fields.startDate).toContain(today);
    const moved = await replace(id, { startDate: addDays(today, 2), frequency: "monthly" });
    expect(moved.status).toBe(200);
    // What was already waiting is still owed.
    expect(moved.body.nextDate).toBe(today);
    expect((await upcoming()).upcoming[0].dueDate).toBe(addDays(today, 2));
    await remove(id);
  });

  it("validates what it is given", async () => {
    const cases: [object, string][] = [
      [{ categoryId: null }, "categoryId"],
      [{ categoryId: ids.Salary }, "categoryId"],
      [{ amount: "0" }, "amount"],
      [{ endDate: addDays(weekAgo, -1) }, "endDate"],
      [{ startDate: addDays(today, -400) }, "startDate"],
      [{ toAccountId: wallet }, "toAccountId"],
      [{ type: "transfer", toAccountId: bank, categoryId: null }, "toAccountId"],
      [{ type: "transfer", toAccountId: wallet }, "categoryId"],
      [{ interval: 0 }, "interval"],
    ];
    for (const [changes, field] of cases) {
      const result = await add(changes);
      expect(result.status, field).toBe(422);
      expect(result.body.error.fields, field).toHaveProperty(field);
    }
  });

  it("shows a far-off rule's next date and ends at its end date", async () => {
    const start = addDays(today, 500);
    const id = await added({ frequency: "yearly", startDate: start });
    expect((await read(id)).nextDate).toBe(start);
    const ended = await replace(id, {
      startDate: weekAgo,
      endDate: weekAgo,
      frequency: "yearly",
    });
    expect(ended.body.nextDate).toBe(weekAgo);
    await act(SKIP, id, { dueDate: weekAgo });
    expect((await read(id)).nextDate).toBeNull();
    expect(
      dueDates(
        { frequency: "yearly", interval: 1, startDate: weekAgo, endDate: weekAgo },
        weekAgo,
        addDays(today, 900),
      ),
    ).toEqual([weekAgo]);
    await remove(id);
  });
});

describe("accounts and categories in use", () => {
  it("cannot be deleted while a rule points at them", async () => {
    const spare = await open("Spare");
    const id = await added({ accountId: spare, startDate: nextWeek });
    const account = await call(
      DROP_ACCOUNT,
      me,
      `/api/v1/accounts/${spare}`,
      "DELETE",
      undefined,
      spare,
    );
    expect(account.body.error.code).toBe("ACCOUNT_IN_USE");
    const category = await call(
      DROP_CATEGORY,
      me,
      `/api/v1/categories/${ids["House rent"]}`,
      "DELETE",
      undefined,
      ids["House rent"],
    );
    expect(category.body.error.code).toBe("CATEGORY_IN_USE");
    await remove(id);
  });
});

describe("another person's data", () => {
  it("is invisible and cannot be changed or used", async () => {
    const id = await added({ startDate: today, payee: "Private" });
    expect((await upcoming(other)).due).toEqual([]);
    expect((await call(list.GET, other, "/api/v1/recurring")).body.rules).toEqual([]);
    const attempts = [
      call(one.GET, other, `/api/v1/recurring/${id}`, "GET", undefined, id),
      remove(id, other),
      act(CONFIRM, id, { dueDate: today }, other),
      act(SKIP, id, { dueDate: today }, other),
      act(REOPEN, id, { dueDate: today }, other),
    ];
    for (const result of await Promise.all(attempts)) expect(result.status).toBe(404);
    const borrowed = await add({}, other);
    expect(borrowed.body.error.fields.accountId).toBe("That account does not exist");
    // Even a direct query in the other vault finds no rows.
    const rows = await withVault(other.id, (tx) => tx.select().from(recurringOccurrences));
    expect(rows).toEqual([]);
    expect((await read(id)).occurrences).toMatchObject([{ status: "pending" }]);
    await remove(id);
  });
});
