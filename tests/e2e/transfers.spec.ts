import { expect, type Page } from "@playwright/test";
import { createVault, expectSound, newClient, register, test, choose } from "./helpers";

const headers = { origin: "http://localhost:3100" };
const main = (page: Page) => page.getByRole("main");
const save = (page: Page) => page.getByRole("button", { name: "Save", exact: true });
const balance = (page: Page) => main(page).getByText("Balance", { exact: true }).locator("..");

async function freshUser(
  browser: Parameters<typeof newClient>[0],
  email: string,
  options: Parameters<typeof newClient>[1] = {},
  bankName = "City Bank",
) {
  const page = await newClient(browser, options);
  await register(page, "Mover", email);
  await createVault(page, "Moving");
  const ids: Record<string, string> = {};
  for (const [key, name, type, currency, openingBalance] of [
    ["bank", bankName, "bank", "BDT", "10000"],
    ["cash", "Cash", "cash", "BDT", "0"],
    ["card", "Visa", "credit_card", "BDT", "-3000"],
    ["dollars", "Dollars", "savings", "USD", "0"],
  ] as const) {
    const response = await page.request.post("/api/v1/accounts", {
      headers,
      data: { name, type, currency, openingBalance, openingDate: "2026-01-01" },
    });
    ids[key] = (await response.json()).id;
  }
  return { page, ids };
}

test("transfer with a fee, correct it, delete and undo", async ({ browser }) => {
  const { page, ids } = await freshUser(browser, "tf-flow@example.test");
  await page.goto("/transactions/new");
  await page.getByLabel("Amount").fill("2000");
  await page.getByText("transfer", { exact: true }).click();

  await save(page).click();
  await expect(main(page)).toContainText("Choose an account");
  await choose(page.getByLabel("From"), ids.bank!);
  await choose(page.getByLabel("To", { exact: true }), ids.bank!);
  await page.getByLabel("Amount (BDT)").fill("2000");
  await save(page).click();
  await expect(main(page)).toContainText("Choose a different account");

  await choose(page.getByLabel("To", { exact: true }), ids.cash!);
  await page.getByLabel("Fee (optional)").fill("15");
  await save(page).click();
  await expect(main(page)).toContainText("Choose a category for the fee");
  await choose(page.getByLabel("Fee category"), { label: "Other expenses" });
  await save(page).click();

  const row = main(page).getByRole("link", { name: /City Bank → Cash/ });
  await expect(row).toContainText("৳ 2,000.00");
  await expect(row).toContainText("Fee ৳ 15.00");

  // Each account shows its own side.
  await page.goto(`/accounts/${ids.bank}`);
  await expect(balance(page)).toContainText("৳ 7,985.00");
  await expect(row).toContainText("-৳ 2,000.00");
  await page.goto(`/accounts/${ids.cash}`);
  await expect(row).toContainText("+৳ 2,000.00");
  await expect(row).not.toContainText("Fee");

  // Only the fee is spending.
  await page.goto("/dashboard");
  const month = main(page).locator('dl[aria-label="This month"]');
  await expect(month).toContainText("৳ 15.00");
  await expect(month).not.toContainText("৳ 2,000.00");

  await row.click();
  await expect(page.getByRole("dialog", { name: "Edit transfer" })).toBeVisible();
  await page.getByLabel("Amount (BDT)").fill("2500");
  await page.getByLabel("Fee (optional)").fill("");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(row).toContainText("৳ 2,500.00");
  await expect(row).not.toContainText("Fee");
  // The dialog leaves us where we were; deleted items are reached from the full list.
  await page.goto("/transactions");

  const toast = page.locator("[data-sonner-toast]").filter({ hasText: "Transfer deleted" });
  await row.click();
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(toast).toBeVisible();
  await expect(row).toHaveCount(0);
  await toast.getByRole("button", { name: "Undo" }).click();
  await expect(row).toBeVisible();

  await row.click();
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("link", { name: "Show deleted" }).click();
  await row.click();
  await page.getByRole("button", { name: "Restore" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(row).toHaveCount(0);
  await page.goto("/transactions");
  await expect(row).toBeVisible();
});

test("pay a card, exchange currency, and keep the newest first", async ({ browser }) => {
  const { page, ids } = await freshUser(browser, "tf-card@example.test");
  await page.goto(`/accounts/${ids.card}`);
  await page.getByRole("link", { name: "Pay this card" }).click();
  await expect(page.getByLabel("To", { exact: true })).toHaveAttribute("data-value", ids.card!);
  await choose(page.getByLabel("From"), ids.bank!);
  await page.getByLabel("Amount (BDT)").fill("3000");
  await save(page).click();
  await expect(main(page)).toContainText("Visa");
  await page.goto(`/accounts/${ids.card}`);
  await expect(balance(page)).toContainText("৳ 0.00");

  await page.goto("/transactions/new?type=transfer");
  await choose(page.getByLabel("From"), ids.bank!);
  await choose(page.getByLabel("To", { exact: true }), ids.dollars!);
  await page.getByLabel("Amount (BDT)").fill("1200");
  await save(page).click();
  await expect(main(page)).toContainText("Enter an amount");
  await page.getByLabel("Amount received (USD)").fill("10");
  await save(page).click();
  await expect(main(page).getByRole("link", { name: /City Bank → Dollars/ })).toContainText(
    "$10.00",
  );

  // Changing where it went must not reuse the dollar figure.
  await main(page)
    .getByRole("link", { name: /City Bank → Dollars/ })
    .click();
  await choose(page.getByLabel("To", { exact: true }), ids.cash!);
  await expect(page.getByLabel("Amount received (USD)")).toHaveCount(0);
  await choose(page.getByLabel("To", { exact: true }), ids.dollars!);
  await expect(page.getByLabel("Amount received (USD)")).toHaveValue("10.00");

  // An expense recorded after the transfers on the same day sits above them.
  await page.goto("/transactions/new");
  await choose(page.getByLabel("Account"), ids.cash!);
  await page.getByLabel("Amount (BDT)").fill("5");
  await choose(page.getByLabel("Category"), { label: "Food" });
  await save(page).click();
  const rows = main(page).getByRole("listitem");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText("Food");
  await expect(rows.nth(1)).toContainText("City Bank → Dollars");
  await expect(rows.nth(2)).toContainText("City Bank → Visa");
});

test("nothing can be chosen before the page is ready to keep it", async ({ browser }) => {
  const { page, ids } = await freshUser(browser, "tf-slow@example.test");
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/_next/static/**/*.js", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/transactions/new?type=transfer", { waitUntil: "commit" });
  await expect(page.getByLabel("From")).toBeDisabled();
  release();
  await choose(page.getByLabel("From"), ids.bank!);
  await expect(page.getByLabel("Amount (BDT)")).toBeVisible();
});

const sizes = {
  mobile: { width: 375, height: 740 },
  tablet: { width: 820, height: 1000 },
  desktop: { width: 1280, height: 800 },
};

for (const colorScheme of ["light", "dark"] as const) {
  for (const [size, viewport] of Object.entries(sizes)) {
    test(`transfer screens are accessible and fit: ${size}, ${colorScheme}`, async ({
      browser,
    }) => {
      const { page, ids } = await freshUser(
        browser,
        `tf-${size}-${colorScheme}@example.test`,
        { viewport, colorScheme },
        "W".repeat(60),
      );
      await page.goto("/transactions/new?type=transfer");
      await choose(page.getByLabel("From"), ids.bank!);
      await choose(page.getByLabel("To", { exact: true }), ids.dollars!);
      await page.getByLabel("Amount (BDT)").fill("90000000000000000");
      await page.getByLabel("Amount received (USD)").fill("90000000000000000");
      await page.getByLabel("Fee (optional)").fill("90000000000000000");
      await choose(page.getByLabel("Fee category"), { label: "Food" });
      await expectSound(page);
      await save(page).click();
      await expect(page).toHaveURL(/\/transactions$/);
      await expectSound(page);
      await page.screenshot({ path: `test-results/shots/transfers-${size}-${colorScheme}.png` });
      await main(page).getByRole("listitem").getByRole("link").click();
      await expectSound(page);
      await page.getByRole("button", { name: "Delete" }).click();
      await expect(page.getByRole("dialog")).toBeHidden();
      await page.goto("/transactions?deleted=true");
      await main(page).getByRole("listitem").getByRole("link").click();
      await expectSound(page);
    });
  }
}
