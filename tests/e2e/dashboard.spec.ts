import { expect, type Page } from "@playwright/test";
import { createVault, expectSound, newClient, register, test } from "./helpers";

const headers = { origin: "http://localhost:3100" };
const main = (page: Page) => page.getByRole("main");

async function freshUser(
  browser: Parameters<typeof newClient>[0],
  email: string,
  options: Parameters<typeof newClient>[1] = {},
) {
  const page = await newClient(browser, options);
  await register(page, "Viewer", email);
  await createVault(page, "Household");
  return page;
}

/** An account, income and spending dated today, and a dollar account beside them. */
async function fill(page: Page) {
  const post = async (url: string, data: object) => {
    const response = await page.request.post(url, { headers, data });
    expect(response.status()).toBe(201);
    return response.json();
  };
  const open = { type: "bank", openingDate: "2026-01-01" };
  const bank = await post("/api/v1/accounts", {
    ...open,
    name: "City Bank",
    currency: "BDT",
    openingBalance: "100000",
  });
  await post("/api/v1/accounts", { ...open, name: "Dollars", currency: "USD" });
  const { categories } = await (await page.request.get("/api/v1/categories")).json();
  const id = (name: string) => categories.find((c: { name: string }) => c.name === name).id;
  const add = (type: string, category: string, amount: string) =>
    post("/api/v1/transactions", {
      type,
      accountId: bank.id,
      categoryId: id(category),
      amount,
    });
  await add("income", "Salary", "80000");
  await add("expense", "Food", "3000");
  await add("expense", "Transport", "1000");
  await page.reload();
}

test("the dashboard adds up, with tooltips and tables behind the charts", async ({ browser }) => {
  const page = await freshUser(browser, "dash@example.test");
  await expect(main(page)).toContainText("Getting started");
  await expect(main(page)).toContainText("Record income or spending");

  await fill(page);
  await expect(main(page).getByRole("region", { name: "Net worth" })).toContainText(
    "৳ 1,76,000.00",
  );
  const month = main(page).locator('dl[aria-label="This month"]');
  await expect(month).toContainText("৳ 80,000.00");
  await expect(month).toContainText("৳ 4,000.00");
  await expect(month).toContainText("৳ 76,000.00");
  await expect(main(page)).toContainText("75%");
  await expect(main(page)).toContainText("25%");

  const bars = main(page).locator(".recharts-bar-rectangle path").first();
  await expect(bars).toBeVisible();
  await main(page).locator(".recharts-bar-rectangle path").last().hover();
  await expect(page.locator(".recharts-tooltip-wrapper").first()).toContainText("৳ 4,000.00");

  await main(page).getByText("View as table").first().click();
  await expect(main(page).getByRole("table").first()).toContainText("৳ 80,000.00");

  await expect(main(page).locator(".recharts-area-area")).toBeVisible();
});

test("signing out leaves nothing of one person's figures for the next", async ({ browser }) => {
  const page = await freshUser(browser, "dash-first@example.test");
  await fill(page);
  await expect(main(page)).toContainText("City Bank");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);

  await register(page, "Next", "dash-second@example.test");
  // Hold the replies back: whatever shows meanwhile came from a cache.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/v1/**", async (route) => {
    if (route.request().method() === "GET") await held;
    await route.continue();
  });
  await createVault(page, "Second");
  await expect(main(page)).toContainText("Loading");
  await expect(page.getByText("City Bank")).toHaveCount(0);
  release();
  await expect(main(page)).toContainText("No accounts yet");
});

const sizes = {
  mobile: { width: 375, height: 740 },
  tablet: { width: 820, height: 1000 },
  desktop: { width: 1280, height: 800 },
};

for (const colorScheme of ["light", "dark"] as const) {
  for (const [size, viewport] of Object.entries(sizes)) {
    test(`filled dashboard is accessible and fits: ${size}, ${colorScheme}`, async ({
      browser,
    }) => {
      const page = await freshUser(browser, `dash-${size}-${colorScheme}@example.test`, {
        viewport,
        colorScheme,
      });
      await fill(page);
      await expect(main(page).locator(".recharts-area-area")).toBeVisible();
      await expectSound(page);
      await page.screenshot({
        path: `test-results/shots/dashboard-${size}-${colorScheme}.png`,
        fullPage: true,
      });
    });
  }
}
