import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const email = "swagger@example.test";
const password = "correct horse battery";

// A distinct client address keeps this test out of the other tests' sign-up rate limit.
test.use({ extraHTTPHeaders: { "x-forwarded-for": "198.51.100.20" } });

async function tryIt(page: Page, method: string, url: string, body?: object, id?: string) {
  const block = page.locator(`.opblock-${method.toLowerCase()}`).filter({
    has: page.locator(`[data-path="${url}"]`),
  });
  await block.locator(".opblock-summary-control").click();
  if (id) await block.locator('tr[data-param-name="id"] input').fill(id);
  if (body) await block.locator("textarea.body-param__text").fill(JSON.stringify(body));
  // The reply itself: a panel used before still shows its old status for a moment.
  const path = id ? url.replace("{id}", id) : url;
  const replied = page.waitForResponse(
    (r) => r.request().method() === method && new URL(r.url()).pathname === path,
  );
  await block.getByRole("button", { name: "Execute" }).click();
  const code = (await replied).status();
  // Swagger UI redraws slowly with this many endpoints, well after the reply has arrived.
  const status = block.locator(".live-responses-table tbody .response-col_status");
  await expect(status).toContainText(String(code), { timeout: 20_000 });
  await block.locator(".opblock-summary-control").click();
  return code;
}

test("register, sign in and create a vault entirely from Swagger UI", async ({ page }) => {
  // One long walk through every endpoint, so it grows with each phase.
  test.setTimeout(240_000);
  const errors: string[] = [];
  const external: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (r) => !r.url().startsWith("http://localhost:3100") && external.push(r.url()));

  await page.goto("/api/docs");
  await expect(page.getByText("Vaultoryn API")).toBeVisible();

  expect(await tryIt(page, "GET", "/api/v1/me")).toBe(401);
  expect(await tryIt(page, "POST", "/api/auth/sign-up/email", { name: "S", email, password })).toBe(
    200,
  );

  const outbox = ".data/e2e-mail";
  await expect.poll(() => existsSync(outbox)).toBe(true);
  const mail = readdirSync(outbox)
    .map((file) => JSON.parse(readFileSync(path.join(outbox, file), "utf8")))
    .find((m) => m.to === email);
  await page.request.get(mail.text.match(/https?:\/\/\S+/)[0]);
  await page.context().clearCookies();
  await page.reload();

  expect(await tryIt(page, "POST", "/api/auth/sign-in/email", { email, password })).toBe(200);
  expect(await tryIt(page, "GET", "/api/v1/vault")).toBe(404);
  expect(await tryIt(page, "POST", "/api/v1/vault", { name: "From Swagger" })).toBe(201);
  expect(await tryIt(page, "PATCH", "/api/v1/vault", { baseCurrency: "USD" })).toBe(200);
  expect(await tryIt(page, "GET", "/api/v1/me")).toBe(200);

  const account = { name: "Cash", type: "cash", currency: "USD", openingBalance: "25.50" };
  expect(await tryIt(page, "POST", "/api/v1/accounts", account)).toBe(201);
  expect(await tryIt(page, "GET", "/api/v1/accounts")).toBe(200);
  expect(await tryIt(page, "GET", "/api/v1/accounts/summary")).toBe(200);
  const { accounts } = await (await page.request.get("/api/v1/accounts")).json();
  const { id } = accounts[0];
  const one = "/api/v1/accounts/{id}";
  expect(await tryIt(page, "PATCH", one, { openingBalance: "30" }, id)).toBe(200);
  expect(await tryIt(page, "POST", `${one}/archive`, undefined, id)).toBe(200);
  expect(await tryIt(page, "POST", `${one}/restore`, undefined, id)).toBe(200);

  // The vault already has the defaults, among them "Food".
  expect(await tryIt(page, "POST", "/api/v1/categories/defaults")).toBe(200);
  const food = { name: "Hobbies", kind: "expense" };
  expect(await tryIt(page, "POST", "/api/v1/categories", food)).toBe(201);
  const created = await (await page.request.get("/api/v1/categories")).json();
  const categoryId = created.categories.find((c: { name: string }) => c.name === "Hobbies").id;
  const expenseIds = created.categories
    .filter((c: { kind: string }) => c.kind === "expense")
    .map((c: { id: string }) => c.id);
  const category = "/api/v1/categories/{id}";
  const sub = { name: "Games", kind: "expense", parentId: categoryId };
  expect(await tryIt(page, "POST", "/api/v1/categories", sub)).toBe(201);
  expect(await tryIt(page, "GET", "/api/v1/categories")).toBe(200);
  const order = { kind: "expense", parentId: null, ids: expenseIds };
  expect(await tryIt(page, "PUT", "/api/v1/categories/order", order)).toBe(200);
  expect(await tryIt(page, "PATCH", category, { color: "green" }, categoryId)).toBe(200);
  expect(await tryIt(page, "POST", `${category}/archive`, undefined, categoryId)).toBe(200);
  expect(await tryIt(page, "POST", `${category}/restore`, undefined, categoryId)).toBe(200);
  expect(await tryIt(page, "DELETE", category, undefined, categoryId)).toBe(409);

  const transactions = "/api/v1/transactions";
  const spent = { type: "expense", accountId: id, categoryId: expenseIds[0], amount: "4.25" };
  expect(await tryIt(page, "POST", transactions, spent)).toBe(201);
  expect(await tryIt(page, "GET", transactions)).toBe(200);
  const recorded = await (await page.request.get(transactions)).json();
  const transactionId = recorded.transactions[0].id;
  const transaction = `${transactions}/{id}`;
  expect(await tryIt(page, "GET", transaction, undefined, transactionId)).toBe(200);
  expect(await tryIt(page, "PATCH", transaction, { amount: "5" }, transactionId)).toBe(200);
  expect(await tryIt(page, "DELETE", one, undefined, id)).toBe(409);
  expect(await tryIt(page, "DELETE", transaction, undefined, transactionId)).toBe(204);
  expect(await tryIt(page, "POST", `${transaction}/restore`, undefined, transactionId)).toBe(200);
  expect(await tryIt(page, "DELETE", transaction, undefined, transactionId)).toBe(204);
  expect(await tryIt(page, "GET", "/api/v1/reports/overview")).toBe(200);
  expect(await tryIt(page, "GET", "/api/v1/reports/period")).toBe(200);

  const second = await page.request.post("/api/v1/accounts", {
    headers: { origin: "http://localhost:3100" },
    data: { name: "Wallet", type: "cash", currency: "USD" },
  });
  const wallet = (await second.json()).id;
  const transfers = "/api/v1/transfers";
  const moved = { fromAccountId: id, toAccountId: wallet, amount: "5" };
  expect(await tryIt(page, "POST", transfers, moved)).toBe(201);
  expect(await tryIt(page, "GET", transfers)).toBe(200);
  const sent = await (await page.request.get(transfers)).json();
  const transferId = sent.transfers[0].id;
  const transfer = `${transfers}/{id}`;
  expect(await tryIt(page, "GET", transfer, undefined, transferId)).toBe(200);
  expect(await tryIt(page, "PATCH", transfer, { amount: "6" }, transferId)).toBe(200);
  expect(await tryIt(page, "GET", "/api/v1/activity")).toBe(200);
  expect(await tryIt(page, "GET", "/api/v1/payees")).toBe(200);
  expect(await tryIt(page, "GET", "/api/v1/rates")).toBe(200);
  expect(await tryIt(page, "POST", "/api/v1/rates/refresh")).toBe(200);
  const own = { currency: "BDT", rate: "0.0082" };
  expect(await tryIt(page, "PUT", "/api/v1/rates/own", own)).toBe(200);
  expect(await tryIt(page, "GET", "/api/v1/rates/own")).toBe(200);
  const listed = await page.request.get("/api/v1/rates/own");
  const [{ id: rateId }] = (await listed.json()).rates;
  expect(await tryIt(page, "DELETE", "/api/v1/rates/own/{id}", undefined, rateId)).toBe(204);
  const budget = { categoryId, amount: "100", rollover: true };
  expect(await tryIt(page, "PUT", "/api/v1/budgets", budget)).toBe(200);
  expect(await tryIt(page, "GET", "/api/v1/budgets")).toBe(200);
  expect(await tryIt(page, "POST", "/api/v1/budgets/copy", { month: "2099-01" })).toBe(200);
  const month = await (await page.request.get("/api/v1/budgets")).json();
  const budgetId = month.budgets[0].id;
  expect(await tryIt(page, "DELETE", "/api/v1/budgets/{id}", undefined, budgetId)).toBe(204);
  const bulk = { ids: [transactionId], categoryId: expenseIds[1] };
  const restored = `${transactions}/{id}/restore`;
  expect(await tryIt(page, "POST", restored, undefined, transactionId)).toBe(200);
  expect(await tryIt(page, "POST", `${transactions}/bulk-category`, bulk)).toBe(200);
  expect(await tryIt(page, "DELETE", `${transactions}/{id}`, undefined, transactionId)).toBe(204);
  expect(await tryIt(page, "DELETE", transfer, undefined, transferId)).toBe(204);
  expect(await tryIt(page, "POST", `${transfer}/restore`, undefined, transferId)).toBe(200);
  expect(await tryIt(page, "DELETE", transfer, undefined, transferId)).toBe(204);

  const recurring = "/api/v1/recurring";
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date());
  const rent = {
    name: "Rent",
    type: "expense",
    accountId: id,
    categoryId: expenseIds[0],
    amount: "1",
    frequency: "monthly",
    startDate: today,
  };
  expect(await tryIt(page, "POST", recurring, rent)).toBe(201);
  expect(await tryIt(page, "GET", recurring)).toBe(200);
  expect(await tryIt(page, "GET", `${recurring}/upcoming`)).toBe(200);
  expect(await tryIt(page, "POST", `${recurring}/run`)).toBe(200);
  const rules = await (await page.request.get(recurring)).json();
  const ruleId = rules.rules[0].id;
  const rule = `${recurring}/{id}`;
  const due = { dueDate: today };
  expect(await tryIt(page, "GET", rule, undefined, ruleId)).toBe(200);
  expect(await tryIt(page, "PUT", rule, { ...rent, amount: "2" }, ruleId)).toBe(200);
  expect(await tryIt(page, "POST", `${rule}/skip`, due, ruleId)).toBe(200);
  expect(await tryIt(page, "POST", `${rule}/reopen`, due, ruleId)).toBe(200);
  expect(await tryIt(page, "POST", `${rule}/confirm`, due, ruleId)).toBe(200);
  expect(await tryIt(page, "DELETE", one, undefined, id)).toBe(409);
  expect(await tryIt(page, "DELETE", rule, undefined, ruleId)).toBe(204);
  const posted = await (await page.request.get(transactions)).json();
  const postedId = posted.transactions[0].id;
  expect(await tryIt(page, "DELETE", transaction, undefined, postedId)).toBe(204);

  const goals = "/api/v1/goals";
  const laptop = { name: "Laptop", targetAmount: "100", currency: "USD" };
  expect(await tryIt(page, "POST", goals, laptop)).toBe(201);
  expect(await tryIt(page, "GET", goals)).toBe(200);
  const saving = await (await page.request.get(goals)).json();
  const goalId = saving.goals[0].id;
  const goal = `${goals}/{id}`;
  expect(await tryIt(page, "PUT", goal, { ...laptop, targetAmount: "200" }, goalId)).toBe(200);
  const contributions = `${goal}/contributions`;
  expect(await tryIt(page, "POST", contributions, { amount: "5" }, goalId)).toBe(201);
  expect(await tryIt(page, "GET", goal, undefined, goalId)).toBe(200);
  const detail = await (await page.request.get(`${goals}/${goalId}`)).json();
  // Two path values, so the second is filled in before the usual steps.
  const removal = `${contributions}/{contributionId}`;
  const block = page.locator(".opblock-delete").filter({
    has: page.locator(`[data-path="${removal}"]`),
  });
  await block.locator(".opblock-summary-control").click();
  await block.locator('tr[data-param-name="id"] input').fill(goalId);
  await block
    .locator('tr[data-param-name="contributionId"] input')
    .fill(detail.contributions[0].id);
  const removed = page.waitForResponse(
    (r) => r.request().method() === "DELETE" && r.url().includes("/contributions/"),
  );
  await block.getByRole("button", { name: "Execute" }).click();
  expect((await removed).status()).toBe(204);
  await block.locator(".opblock-summary-control").click();
  expect(await tryIt(page, "POST", `${goal}/archive`, undefined, goalId)).toBe(200);
  expect(await tryIt(page, "POST", `${goal}/restore`, undefined, goalId)).toBe(200);
  expect(await tryIt(page, "DELETE", goal, undefined, goalId)).toBe(204);
  expect(await tryIt(page, "DELETE", one, undefined, id)).toBe(204);

  expect(errors).toEqual([]);
  expect(external).toEqual([]);
});
