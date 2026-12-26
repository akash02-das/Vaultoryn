/** Downloads are off in these tests, so converting relies on rates set by hand. */
import { expect, type Page } from "@playwright/test";
import { createVault, expectSound, newClient, register, test } from "./helpers";

const headers = { origin: "http://localhost:3100" };
const main = (page: Page) => page.getByRole("main");
const netWorth = (page: Page) => main(page).getByRole("region", { name: "Net worth" });

async function setUp(
  browser: Parameters<typeof newClient>[0],
  email: string,
  options: Parameters<typeof newClient>[1] = {},
) {
  const page = await newClient(browser, options);
  await register(page, "Traveller", email);
  await createVault(page, "Household");
  const ids: string[] = [];
  for (const [name, currency, openingBalance] of [
    ["City Bank", "BDT", "1000"],
    ["Dollars", "USD", "100"],
  ]) {
    const response = await page.request.post("/api/v1/accounts", {
      headers,
      data: { name, currency, openingBalance, type: "bank", openingDate: "2026-01-01" },
    });
    expect(response.status()).toBe(201);
    ids.push((await response.json()).id);
  }
  return { page, dollars: ids[1]! };
}

async function saveRate(page: Page, rate: string) {
  await page.getByLabel("1 USD in BDT").fill(rate);
  await page.getByRole("button", { name: "Save rate" }).click();
}

test("set a rate, see totals convert, change base currency and remove it", async ({ browser }) => {
  const { page, dollars } = await setUp(browser, "rates@example.test");
  await page.goto("/dashboard");
  await expect(netWorth(page)).toContainText("৳ 1,000.00");
  await expect(netWorth(page)).toContainText("Not included");

  await netWorth(page).getByRole("link", { name: "Set a rate for USD" }).click();
  await expect(page).toHaveURL(/\/settings\/rates\?currency=USD$/);
  const yours = main(page).getByRole("region", { name: "Your currencies" });
  await expect(yours).toContainText("No rate yet");

  await saveRate(page, "0");
  await expect(main(page)).toContainText("Enter a rate above zero");
  await saveRate(page, "120.5");
  await expect(yours).toContainText("1 USD = 120.5 BDT");
  await expect(yours).toContainText("Your rate");
  await expect(main(page).getByRole("list", { name: "Your rates" })).toContainText("120.5");

  await page.getByRole("button", { name: "Update now" }).click();
  await expect(page.getByText("No new rates to download right now")).toBeVisible();

  await page.goto("/dashboard");
  await expect(netWorth(page)).toContainText("৳ 13,050.00");
  await expect(netWorth(page)).toContainText("Includes USD, converted");
  await expect(netWorth(page)).not.toContainText("Not included");
  await expect(main(page)).toContainText("≈ ৳ 12,050.00");

  await page.goto(`/accounts/${dollars}`);
  await expect(main(page)).toContainText("$100.00");
  await expect(main(page)).toContainText("at 1 USD = 120.5 BDT");

  // Totals follow the new base; the account keeps its own amount.
  await page.goto("/settings");
  await main(page)
    .getByRole("link", { name: /Currencies and rates/ })
    .click();
  await page.getByLabel("Show totals in").selectOption("USD");
  await page.getByRole("button", { name: "Change currency" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Change currency" }).click();
  await expect(page.getByText("Totals are now in USD")).toBeVisible();
  await expect(main(page)).toContainText("You have not set any rates");
  await page.goto("/dashboard");
  await expect(netWorth(page)).toContainText("$100.00");
  await expect(netWorth(page)).toContainText("BDT");

  await page.goto("/settings/rates");
  await page.getByLabel("Show totals in").selectOption("BDT");
  await page.getByRole("button", { name: "Change currency" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Change currency" }).click();
  await page.getByRole("button", { name: "Remove" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
  await expect(main(page)).toContainText("You have not set any rates");
  await expect(yours).toContainText("No rate yet");
});

test("an old rate is called out of date", async ({ browser }) => {
  const { page, dollars } = await setUp(browser, "rates-stale@example.test");
  await page.route("**/api/v1/accounts/summary", async (route) => {
    const response = await route.fetch();
    const converted = {
      accountId: dollars,
      currency: "USD",
      balance: "100.00",
      balanceInBase: "12000.00",
      rate: "120",
      rateDate: "2026-01-05",
      source: "frankfurter",
      stale: true,
    };
    await route.fulfill({
      response,
      json: { ...(await response.json()), converted: [converted], otherCurrencies: [] },
    });
  });
  await page.goto("/dashboard");
  await expect(netWorth(page)).toContainText("Out of date: the USD rate is from 5 Jan 2026");
  await expectSound(page);
});

const sizes = {
  mobile: { width: 375, height: 740 },
  tablet: { width: 820, height: 1000 },
  desktop: { width: 1280, height: 800 },
};

for (const colorScheme of ["light", "dark"] as const) {
  for (const [size, viewport] of Object.entries(sizes)) {
    test(`rates screens are accessible and fit: ${size}, ${colorScheme}`, async ({ browser }) => {
      const { page } = await setUp(browser, `rates-${size}-${colorScheme}@example.test`, {
        viewport,
        colorScheme,
      });
      await page.goto("/settings/rates");
      await saveRate(page, "120.5");
      await expect(main(page).getByRole("list", { name: "Your rates" })).toBeVisible();
      await main(page).getByText("Other currencies").click();
      for (const [name, path] of [
        ["rates", "/settings/rates"],
        ["rates-dashboard", "/dashboard"],
        ["rates-accounts", "/accounts"],
      ] as const) {
        if (name !== "rates") {
          await page.goto(path);
          await expect(main(page)).toContainText("≈ ৳ 12,050.00");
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
