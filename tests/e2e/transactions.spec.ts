import { expect, type Page } from "@playwright/test";
import { createVault, expectSound, newClient, pickDate, register, test, choose } from "./helpers";

async function freshUser(
  browser: Parameters<typeof newClient>[0],
  email: string,
  options: Parameters<typeof newClient>[1] = {},
  account = { name: "Cash", openingBalance: "1000" },
) {
  const page = await newClient(browser, options);
  await register(page, "Spender", email);
  await createVault(page, "Spending");
  await addAccount(page, { type: "cash", currency: "BDT", ...account });
  return page;
}

/** Opened in the past, so transactions can be dated before today. */
async function addAccount(page: Page, data: object) {
  const response = await page.request.post("/api/v1/accounts", {
    headers: { origin: "http://localhost:3100" },
    data: { openingDate: "2026-01-01", ...data },
  });
  expect(response.status()).toBe(201);
}

const main = (page: Page) => page.getByRole("main");
const save = (page: Page) => page.getByRole("button", { name: "Save", exact: true });

test("record, correct, delete and undo", async ({ browser }) => {
  const page = await freshUser(browser, "tx-flow@example.test");
  await page.getByRole("link", { name: "Transactions", exact: true }).click();
  await expect(main(page)).toContainText("No transactions yet");

  await page.getByRole("link", { name: "Add transaction" }).click();
  await expect(page.getByLabel("Account")).not.toHaveAttribute("data-value", "");
  await save(page).click();
  await expect(page.getByRole("dialog")).toContainText("Enter an amount");
  await expect(page.getByRole("dialog")).toContainText("Choose a category");

  await page.getByLabel("Amount (BDT)").fill("250.50");
  await choose(page.getByLabel("Category"), { label: "Food" });
  await page.getByLabel("Paid to (optional)").fill("Corner shop");
  await save(page).click();
  await expect(main(page)).toContainText("Corner shop");
  await expect(main(page)).toContainText("-৳ 250.50");

  await page.getByRole("link", { name: "Add transaction" }).click();
  await page.getByText("income", { exact: true }).click();
  await page.getByLabel("Amount (BDT)").fill("500");
  await choose(page.getByLabel("Category"), { label: "Salary" });
  await save(page).click();
  await expect(main(page)).toContainText("+৳ 500.00");

  await page.getByRole("link", { name: /Corner shop/ }).click();
  await page.getByLabel("Amount (BDT)").fill("300");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(main(page)).toContainText("-৳ 300.00");

  const toast = page.locator("[data-sonner-toast]").filter({ hasText: "Transaction deleted" });
  await page.getByRole("link", { name: /Corner shop/ }).click();
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(toast).toBeVisible();
  await expect(main(page)).not.toContainText("Corner shop");
  await toast.getByRole("button", { name: "Undo" }).click();
  await expect(main(page)).toContainText("Corner shop");

  await page.getByRole("link", { name: /Corner shop/ }).click();
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.getByRole("link", { name: "Show deleted" }).click();
  await page.getByRole("link", { name: /Corner shop/ }).click();
  await page.getByRole("button", { name: "Restore" }).click();
  await expect(main(page)).toContainText("Corner shop");

  await page.getByRole("link", { name: "Dashboard" }).click();
  await expect(main(page)).toContainText("৳ 1,200.00");
  await expect(main(page)).not.toContainText("Getting started");
  await expect(main(page).getByRole("region", { name: "Net worth", exact: true })).toBeVisible();
});

test("refunds, other currencies and changing account", async ({ browser }) => {
  const page = await freshUser(browser, "tx-currency@example.test");
  await addAccount(page, { name: "Dollars", type: "savings", currency: "USD" });

  await page.goto("/transactions/new");
  await choose(page.getByLabel("Account"), { label: "Cash" });
  await page.getByLabel("Amount (BDT)").fill("1200");
  await choose(page.getByLabel("Category"), { label: "Food" });
  await page.getByLabel("This is a refund").check();
  await choose(page.getByLabel("Charged in another currency?"), "USD");
  await page.getByLabel("Charged amount (USD)").fill("10");
  await save(page).click();
  await expect(main(page)).toContainText("+৳ 1,200.00");
  await expect(main(page)).toContainText("$10.00");
  await expect(main(page)).toContainText("Refund");

  // Moving to a dollar account must not reuse the taka figure.
  await page.getByRole("link", { name: /Food/ }).click();
  await choose(page.getByLabel("Account"), { label: "Dollars" });
  await expect(page.getByLabel("Amount (USD)")).toHaveValue("");
  await expect(page.getByLabel("Charged in another currency?")).toHaveAttribute("data-value", "");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("dialog")).toContainText("Enter an amount");
  await choose(page.getByLabel("Account"), { label: "Cash" });
  await expect(page.getByLabel("Amount (BDT)")).toHaveValue("1200.00");
});

test("a lost reply does not record twice, and errors are explained", async ({ browser }) => {
  const page = await freshUser(browser, "tx-retry@example.test");
  await page.goto("/transactions/new");
  await page.getByLabel("Amount (BDT)").fill("75");
  await choose(page.getByLabel("Category"), { label: "Food" });

  await pickDate(page, "Date", "2025-12-01");
  await save(page).click();
  await expect(main(page)).toContainText("The balance of Cash starts on 2026-01-01");
  await pickDate(page, "Date", "2026-02-01");

  // The server saves it, but the reply never arrives.
  await page.route("**/api/v1/transactions", async (route) => {
    await route.fetch();
    await route.abort();
  });
  await save(page).click();
  await expect(main(page).getByRole("alert")).toContainText("Could not reach");
  await page.unroute("**/api/v1/transactions");
  await save(page).click();
  await expect(page).toHaveURL(/\/transactions$/);
  await expect(main(page).getByRole("listitem")).toHaveCount(1);
});

const sizes = {
  mobile: { width: 375, height: 740 },
  tablet: { width: 820, height: 1000 },
  desktop: { width: 1280, height: 800 },
};

for (const colorScheme of ["light", "dark"] as const) {
  for (const [size, viewport] of Object.entries(sizes)) {
    test(`transaction screens are accessible and fit: ${size}, ${colorScheme}`, async ({
      browser,
    }) => {
      // Longest names and very large amounts are the hardest to fit.
      const page = await freshUser(
        browser,
        `tx-${size}-${colorScheme}@example.test`,
        { viewport, colorScheme },
        { name: "W".repeat(60), openingBalance: "0" },
      );
      await page.goto("/transactions");
      await expectSound(page);
      await page.goto("/transactions/new");
      await expectSound(page);
      await page.getByLabel("Amount (BDT)").fill("90000000000000000");
      await choose(page.getByLabel("Category"), { label: "Food" });
      await page.getByLabel("Paid to (optional)").fill("W".repeat(100));
      await choose(page.getByLabel("Charged in another currency?"), "USD");
      await page.getByLabel("Charged amount (USD)").fill("90000000000000000");
      await save(page).click();
      await expect(page).toHaveURL(/\/transactions$/);
      await expectSound(page);
      await main(page).getByRole("listitem").getByRole("link").click();
      await expectSound(page);
      await page.getByRole("button", { name: "Delete" }).click();
      await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
      await expectSound(page);
      await page.goto("/transactions?deleted=true");
      await main(page).getByRole("listitem").getByRole("link").click();
      await expectSound(page);
    });
  }
}
