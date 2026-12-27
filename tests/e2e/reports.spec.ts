import { expect, type Page } from "@playwright/test";
import { createVault, expectSound, newClient, pickDate, register, test } from "./helpers";

const headers = { origin: "http://localhost:3100" };
const main = (page: Page) => page.getByRole("main");
const totals = (page: Page) => main(page).getByRole("region", { name: "Totals" });
const eye = (page: Page) => page.getByRole("button", { name: "Privacy mode" });

/** Dates in the vault's timezone: today, and the 5th of last month. */
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date());
const [year, month] = today.split("-").map(Number);
const lastMonth = new Date(Date.UTC(year!, month! - 2, 5)).toISOString().slice(0, 10);

async function setUp(
  browser: Parameters<typeof newClient>[0],
  email: string,
  options: Parameters<typeof newClient>[1] = {},
) {
  const page = await newClient(browser, options);
  await register(page, "Reader", email);
  await createVault(page, "Household");
  const post = async (url: string, data: object) => {
    const response = await page.request.post(url, { headers, data });
    expect(response.status()).toBe(201);
    return response.json();
  };
  const bank = await post("/api/v1/accounts", {
    name: "City Bank",
    currency: "BDT",
    openingBalance: "100000",
    type: "bank",
    openingDate: "2026-01-01",
  });
  const { categories } = await (await page.request.get("/api/v1/categories")).json();
  const id = (name: string) => categories.find((c: { name: string }) => c.name === name).id;
  const add = (type: string, category: string, amount: string, date: string) =>
    post("/api/v1/transactions", {
      type,
      accountId: bank.id,
      categoryId: id(category),
      amount,
      date,
    });
  await add("income", "Salary", "50000", today);
  await add("expense", "Food", "3000", today);
  await add("expense", "Transport", "2000", today);
  await add("expense", "Food", "700", lastMonth);
  return page;
}

test("read a report, change the range and open a category's transactions", async ({ browser }) => {
  const page = await setUp(browser, "reports@example.test");
  await page.goto("/dashboard");
  await expect(main(page)).toContainText("Savings rate: 90%");
  await main(page).getByRole("link", { name: "Full report" }).click();

  await expect(totals(page)).toContainText("৳ 45,000.00");
  await expect(totals(page)).toContainText("90%");
  await expect(main(page)).toContainText("60%");
  await expect(main(page).getByRole("link", { name: "This month" })).toHaveAttribute(
    "aria-current",
    "true",
  );

  await main(page).getByRole("link", { name: "Last month" }).click();
  await expect(totals(page)).toContainText("৳ 700.00");
  await expect(totals(page)).toContainText("No income");

  await main(page).getByRole("link", { name: "Food" }).click();
  await expect(page).toHaveURL(/\/transactions\?categoryId=/);
  await expect(main(page)).toContainText("৳ 700.00");
  await expect(main(page)).not.toContainText("৳ 3,000.00");

  await page.goto("/reports");
  await pickDate(page, "From", lastMonth);
  await page.getByRole("button", { name: "Show" }).click();
  await expect(page).toHaveURL(new RegExp(`from=${lastMonth}&to=${today}`));
  await expect(totals(page)).toContainText("৳ 5,700.00");
});

test("privacy mode blurs every amount and is remembered", async ({ browser }) => {
  const page = await setUp(browser, "reports-private@example.test");
  await page.goto("/dashboard");
  const amounts = main(page).locator(".amount");
  await expect(main(page).locator(".recharts-area-area")).toBeVisible();
  const readable = () =>
    amounts.evaluateAll((all) => all.filter((e) => getComputedStyle(e).filter === "none").length);
  expect(await readable()).toBeGreaterThan(5);

  await eye(page).click();
  await expect(eye(page)).toHaveAttribute("aria-pressed", "true");
  expect(await readable()).toBe(0);
  // No scale is left on any chart to read the figures from.
  const scale = main(page).locator(".recharts-yAxis-tick-labels text");
  expect(await scale.count()).toBeGreaterThan(3);
  for (const label of await scale.all()) await expect(label).toBeHidden();

  // Still hidden after a reload, and on another screen.
  await page.goto("/transactions");
  await expect(amounts.first()).toBeVisible();
  expect(await readable()).toBe(0);
  await eye(page).click();
  expect(await readable()).toBeGreaterThan(0);
});

const sizes = {
  mobile: { width: 375, height: 740 },
  tablet: { width: 820, height: 1000 },
  desktop: { width: 1280, height: 800 },
};

for (const colorScheme of ["light", "dark"] as const) {
  for (const [size, viewport] of Object.entries(sizes)) {
    test(`reports are accessible and fit: ${size}, ${colorScheme}`, async ({ browser }) => {
      const page = await setUp(browser, `reports-${size}-${colorScheme}@example.test`, {
        viewport,
        colorScheme,
      });
      await page.goto("/reports");
      await expect(main(page).locator(".recharts-area-area")).toBeVisible();
      // Settings stays reachable, in the bar or in the header.
      await expect(page.getByRole("link", { name: "Settings" })).toBeVisible();
      await expectSound(page);
      await page.screenshot({
        path: `test-results/shots/reports-${size}-${colorScheme}.png`,
        fullPage: true,
      });
      await eye(page).click();
      await expectSound(page);
      await page.screenshot({
        path: `test-results/shots/reports-private-${size}-${colorScheme}.png`,
        fullPage: true,
      });
    });
  }
}
