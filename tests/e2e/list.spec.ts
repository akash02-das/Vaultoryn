import { expect, test, type Page } from "@playwright/test";
import { createVault, expectSound, newClient, pickDate, register } from "./helpers";

const headers = { origin: "http://localhost:3100" };
const main = (page: Page) => page.getByRole("main");
const rows = (page: Page) => main(page).getByRole("listitem");

async function freshUser(
  browser: Parameters<typeof newClient>[0],
  email: string,
  options: Parameters<typeof newClient>[1] = {},
  extra = 0,
) {
  const page = await newClient(browser, options);
  await register(page, "Searcher", email);
  await createVault(page, "Lists");
  const post = async (url: string, data: object) => {
    const response = await page.request.post(url, { headers, data });
    expect(response.status()).toBe(201);
    return response.json();
  };
  const open = { openingDate: "2026-01-01", currency: "BDT", openingBalance: "100000" };
  const bank = await post("/api/v1/accounts", { ...open, name: "City Bank", type: "bank" });
  const cash = await post("/api/v1/accounts", { ...open, name: "Cash", type: "cash" });
  const { categories } = await (await page.request.get("/api/v1/categories")).json();
  const id = (name: string) => categories.find((c: { name: string }) => c.name === name).id;
  const add = (date: string, payee: string, amount: string, category = "Food", type = "expense") =>
    post("/api/v1/transactions", {
      type,
      date,
      payee,
      amount,
      accountId: bank.id,
      categoryId: id(category),
    });
  await add("2026-02-01", "Tea stall", "20");
  await add("2026-02-02", "Green Line", "900", "Transport");
  await add("2026-02-03", "Employer", "50000", "Salary", "income");
  await post("/api/v1/transfers", {
    date: "2026-02-04",
    fromAccountId: bank.id,
    toAccountId: cash.id,
    amount: "500",
  });
  for (let i = 1; i <= extra; i += 1) await add("2026-01-05", `Shop ${i}`, "10");
  await page.goto("/transactions");
  await expect(rows(page).first()).toBeVisible();
  return { page, bank, cash };
}

test("search, filter, sort and keep it all after a reload", async ({ browser }) => {
  const { page } = await freshUser(browser, "list-find@example.test");
  await expect(main(page)).toContainText("4 results");

  await page.getByLabel("Search").fill("green");
  await expect(rows(page)).toHaveCount(1);
  await expect(page).toHaveURL(/q=green/);
  await page.reload();
  await expect(page.getByLabel("Search")).toHaveValue("green");
  await expect(rows(page)).toHaveCount(1);
  await page.getByLabel("Search").fill("zzz");
  await expect(main(page)).toContainText("Nothing matches");
  await page.getByRole("button", { name: "Clear search and filters" }).click();
  await expect(rows(page)).toHaveCount(4);
  await expect(page.getByLabel("Search")).toHaveValue("");

  await page.getByRole("button", { name: "Filters" }).click();
  await page.getByLabel("Type").selectOption("transfer");
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText("City Bank → Cash");
  await page.getByLabel("Type").selectOption("");

  await expect(page.getByLabel("Min amount")).toBeDisabled();
  await page.getByLabel("Currency").selectOption("BDT");
  await page.getByLabel("Sort by").selectOption("amount-desc");
  await expect(rows(page).first()).toContainText("Employer");
  await expect(rows(page).last()).toContainText("Tea stall");
  await page.getByLabel("Min amount").fill("100");
  await page.getByLabel("Max amount").fill("1,000");
  await expect(rows(page)).toHaveCount(2);
  await page.getByLabel("Currency").selectOption("");
  await expect(rows(page)).toHaveCount(4);

  await pickDate(page, "From date", "2026-02-03");
  await pickDate(page, "To date", "2026-02-03");
  await expect(rows(page)).toHaveCount(1);
  await pickDate(page, "To date", "2026-02-01");
  await expect(main(page)).toContainText("The end date is before the start date");

  await page.goto("/transactions?page=abc&currency=ZZZ");
  await page.getByRole("button", { name: "Clear search and filters" }).last().click();
  await expect(rows(page)).toHaveCount(4);
});

test("pages through a long list", async ({ browser }) => {
  const { page } = await freshUser(browser, "list-pages@example.test", {}, 26);
  await expect(main(page)).toContainText("30 results");
  await expect(rows(page)).toHaveCount(25);
  const pages = page.getByRole("navigation", { name: "Pages" });
  await expect(pages).toContainText("Page 1 of 2");
  await expect(pages.getByRole("button", { name: "Previous" })).toBeDisabled();
  await pages.getByRole("button", { name: "Next" }).click();
  await expect(rows(page)).toHaveCount(5);
  await expect(page).toHaveURL(/page=2/);
  // A new search starts again from the first page.
  await page.getByLabel("Search").fill("Shop");
  await expect(pages).toContainText("Page 1 of 2");
  await page.goto("/transactions?page=9");
  await expect(pages).toContainText("Page 2 of 2");
});

test("change several categories at once", async ({ browser }) => {
  const { page } = await freshUser(browser, "list-bulk@example.test");
  await page.getByRole("button", { name: "Select" }).click();
  await expect(main(page).getByRole("checkbox", { name: /City Bank → Cash/ })).toBeDisabled();
  await main(page)
    .getByRole("checkbox", { name: /Tea stall/ })
    .check();
  await expect(main(page).getByRole("checkbox", { name: /Employer/ })).toBeDisabled();
  await main(page)
    .getByRole("checkbox", { name: /Green Line/ })
    .check();
  await expect(main(page)).toContainText("2 selected");
  await page.getByLabel("New category").selectOption({ label: "Entertainment" });
  await page.getByRole("button", { name: "Change category" }).click();
  await expect(page.getByText("2 categories changed")).toBeVisible();
  await expect(main(page)).toContainText("0 selected");
  await expect(rows(page).filter({ hasText: "Entertainment" })).toHaveCount(2);
  await page.getByRole("button", { name: "Done" }).click();
  await expect(main(page).getByRole("checkbox")).toHaveCount(0);
});

test("quick add fills in what was used last", async ({ browser }) => {
  const { page, bank } = await freshUser(browser, "list-quick@example.test");
  await page.getByRole("button", { name: "Quick add" }).click();
  const form = page.getByRole("form", { name: "Quick add" });
  const save = form.getByRole("button", { name: "Save expense" });
  await save.click();
  await expect(form).toContainText("Enter an amount");
  await expect(form).toContainText("Choose a category");

  await form.getByLabel("Paid to").fill("green line");
  await expect(form.getByLabel("Account")).toHaveValue(bank.id);
  await expect(form.getByLabel("Category").locator("option:checked")).toHaveText("Transport");
  await form.getByLabel("Amount (BDT)").fill("85");
  await save.click();
  await expect(rows(page)).toHaveCount(5);
  await expect(rows(page).first()).toContainText("-৳ 85.00");
  // Ready for the next one.
  await expect(form.getByLabel("Paid to")).toBeFocused();
  await expect(form.getByLabel("Amount (BDT)")).toHaveValue("");

  // A reply that never arrives, then a second press: recorded once.
  await form.getByLabel("Paid to").fill("Tea stall");
  await form.getByLabel("Amount (BDT)").fill("15");
  await page.route("**/api/v1/transactions", async (route) => {
    await route.fetch();
    await route.abort();
  });
  await save.click();
  await expect(form.getByRole("alert")).toContainText("Could not reach");
  await page.unroute("**/api/v1/transactions");
  await save.click();
  await expect(form.getByLabel("Amount (BDT)")).toHaveValue("");
  await expect(rows(page)).toHaveCount(6);
});

const sizes = {
  mobile: { width: 375, height: 740 },
  tablet: { width: 820, height: 1000 },
  desktop: { width: 1280, height: 800 },
};

for (const colorScheme of ["light", "dark"] as const) {
  for (const [size, viewport] of Object.entries(sizes)) {
    test(`list tools are accessible and fit: ${size}, ${colorScheme}`, async ({ browser }) => {
      const { page } = await freshUser(browser, `list-${size}-${colorScheme}@example.test`, {
        viewport,
        colorScheme,
      });
      await page.getByRole("button", { name: "Quick add" }).click();
      await page.getByRole("button", { name: "Filters" }).click();
      await page.getByRole("button", { name: "Select" }).click();
      await main(page)
        .getByRole("checkbox", { name: /Tea stall/ })
        .check();
      await expectSound(page);
      await page.screenshot({
        path: `test-results/shots/list-${size}-${colorScheme}.png`,
        fullPage: true,
      });
    });
  }
}
