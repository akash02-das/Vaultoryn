import { expect, type Page } from "@playwright/test";
import { createVault, expectSound, newClient, register, test, choose } from "./helpers";

const headers = { origin: "http://localhost:3100" };
const main = (page: Page) => page.getByRole("main");
const rows = (page: Page) => main(page).getByRole("list", { name: "Category budgets" });
const row = (page: Page, name: string) =>
  rows(page).getByRole("listitem").filter({ hasText: name });
const total = (page: Page) => main(page).getByRole("region", { name: "Month total" });

async function setUp(
  browser: Parameters<typeof newClient>[0],
  email: string,
  options: Parameters<typeof newClient>[1] = {},
) {
  const page = await newClient(browser, options);
  await register(page, "Planner", email);
  await createVault(page, "Household");
  const account = await page.request.post("/api/v1/accounts", {
    headers,
    data: {
      name: "City Bank",
      currency: "BDT",
      openingBalance: "100000",
      type: "bank",
      openingDate: "2026-01-01",
    },
  });
  const { id: accountId } = await account.json();
  const { categories } = await (await page.request.get("/api/v1/categories")).json();
  const id = (name: string) => categories.find((c: { name: string }) => c.name === name).id;
  for (const [category, amount] of [
    ["Food", "900"],
    ["Transport", "1200"],
    ["Health", "50"],
  ]) {
    const response = await page.request.post("/api/v1/transactions", {
      headers,
      data: { type: "expense", accountId, categoryId: id(category!), amount },
    });
    expect(response.status()).toBe(201);
  }
  return { page };
}

async function openNew(page: Page) {
  const dialog = page.getByRole("dialog", { name: "Add a budget" });
  if (!(await dialog.isVisible())) await page.getByRole("button", { name: "New budget" }).click();
  await expect(dialog).toBeVisible();
  return dialog;
}

async function add(page: Page, category: string, amount: string) {
  const dialog = await openNew(page);
  await choose(page.getByLabel("Category", { exact: true }), { label: category });
  await page.getByLabel("Monthly limit (BDT)").fill(amount);
  await page.getByRole("button", { name: "Add budget" }).click();
  await expect(dialog).toBeHidden();
  await expect(row(page, category)).toBeVisible();
}

test("add, edit and remove budgets and see them on the dashboard", async ({ browser }) => {
  const { page } = await setUp(browser, "budgets@example.test");
  await page.goto("/dashboard");
  await page.getByRole("link", { name: "Set budgets" }).click();
  await expect(main(page)).toContainText("No budgets for this month");

  const dialog = await openNew(page);
  await dialog.getByRole("button", { name: "Add budget" }).click();
  await expect(dialog).toContainText("Choose a category");
  await expect(dialog).toContainText("Enter a valid amount");

  await add(page, "Food", "1,000");
  await add(page, "Transport", "1000");
  await expect(row(page, "Food")).toContainText("Near the limit");
  await expect(row(page, "Food")).toContainText("৳ 100.00 remaining");
  await expect(row(page, "Transport")).toContainText("Over budget");
  await expect(row(page, "Transport")).toContainText("৳ 200.00 over");
  await expect(total(page)).toContainText("৳ 2,000.00");
  await expect(total(page)).toContainText("৳ 2,100.00");
  await expect(total(page)).toContainText("without a budget: ৳ 50.00");

  await row(page, "Food").getByRole("button", { name: "Edit Food" }).click();
  await expect(page.getByLabel("Monthly limit (BDT)")).toHaveValue("1000.00");
  await page.getByLabel("Monthly limit (BDT)").fill("2000");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(row(page, "Food")).toContainText("On track");

  await page.getByRole("link", { name: "Dashboard" }).click();
  await expect(main(page).getByRole("progressbar", { name: "Transport" })).toBeVisible();
  await expect(main(page)).toContainText("Over budget");
  await page.getByRole("link", { name: "All budgets" }).click();

  await row(page, "Transport").getByRole("button", { name: "Remove" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
  await expect(row(page, "Transport")).toHaveCount(0);
});

test("copy last month, roll over and move the start day", async ({ browser }) => {
  const { page } = await setUp(browser, "budgets-months@example.test");
  await page.goto("/budgets");
  const current = await (await page.request.get("/api/v1/budgets")).json();
  await page.getByRole("link", { name: "Previous month" }).click();
  await expect(page).toHaveURL(/month=\d{4}-\d{2}$/);
  await expect(main(page)).toContainText("No budgets for this month");
  await openNew(page);
  await page.getByLabel(/Roll over/).check();
  await add(page, "Food", "500");

  await page.getByRole("link", { name: "Next month" }).click();
  await expect(page).toHaveURL(new RegExp(`month=${current.month}$`));
  await page.getByRole("button", { name: "Copy last month" }).click();
  await expect(page.getByText("Copied 1 from last month")).toBeVisible();
  // Nothing was spent last month, so all of it carries over.
  await expect(row(page, "Food")).toContainText("includes ৳ 500.00 carried over");
  await expect(row(page, "Food")).toContainText("৳ 100.00 remaining");
  await page.getByRole("button", { name: "Copy last month" }).click();
  await expect(page.getByText("Nothing new to copy")).toBeVisible();

  await page.goto("/budgets");
  await choose(page.getByLabel("Starts on day"), "25");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Start day saved")).toBeVisible();
  await expect(main(page)).toContainText(/25 \w+ – 24 \w+ \d{4}/);
});

const sizes = {
  mobile: { width: 375, height: 740 },
  tablet: { width: 820, height: 1000 },
  desktop: { width: 1280, height: 800 },
};

for (const colorScheme of ["light", "dark"] as const) {
  for (const [size, viewport] of Object.entries(sizes)) {
    test(`budget screens are accessible and fit: ${size}, ${colorScheme}`, async ({ browser }) => {
      const { page } = await setUp(browser, `budgets-${size}-${colorScheme}@example.test`, {
        viewport,
        colorScheme,
      });
      await page.goto("/budgets");
      await add(page, "Food", "1000");
      await add(page, "Transport", "1000");
      await add(page, "Health", "1000");
      for (const name of ["budgets", "budgets-dashboard"]) {
        if (name === "budgets-dashboard") {
          await page.goto("/dashboard");
          await expect(main(page).getByRole("progressbar", { name: "Food" })).toBeVisible();
        }
        await expectSound(page);
        await page.screenshot({
          path: `test-results/shots/${name}-${size}-${colorScheme}.png`,
          fullPage: true,
        });
      }
    });
  }
}
