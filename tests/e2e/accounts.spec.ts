import { expect, type Page } from "@playwright/test";
import { createVault, expectSound, newClient, register, test } from "./helpers";

async function freshUser(
  browser: Parameters<typeof newClient>[0],
  email: string,
  options: Parameters<typeof newClient>[1] = {},
) {
  const page = await newClient(browser, options);
  await register(page, "Account Tester", email);
  await createVault(page, "Accounts");
  await page.goto("/accounts");
  return page;
}

type Fields = { name: string; type: string; amount?: string; currency?: string };

async function fill(page: Page, { name, type, amount, currency }: Fields) {
  await page.getByLabel("Account name").fill(name);
  await page.getByLabel("Type").selectOption(type);
  if (currency) await page.getByLabel("Currency").selectOption(currency);
  if (amount) await page.getByLabel(/Opening balance|Amount you owe/).fill(amount);
}

async function add(page: Page, fields: Fields) {
  await page.goto("/accounts/new");
  await fill(page, fields);
  await page.getByRole("button", { name: "Add account" }).click();
  await expect(page.getByRole("heading", { level: 1, name: fields.name })).toBeVisible();
}

const main = (page: Page) => page.getByRole("main");

test("add accounts and see them totalled", async ({ browser }) => {
  const page = await freshUser(browser, "acc-add@example.test");
  await expect(main(page)).toContainText("No accounts yet");

  await page.getByRole("link", { name: "Add account" }).click();
  await fill(page, { name: "City Bank", type: "bank", amount: "1,25,000" });
  await page.getByRole("button", { name: "Add account" }).click();
  await expect(main(page)).toContainText("৳ 1,25,000.00");

  await add(page, { name: "Visa", type: "credit_card", amount: "5000" });
  await expect(main(page)).toContainText("-৳ 5,000.00");
  await add(page, { name: "Dollars", type: "savings", currency: "USD", amount: "200.5" });

  await page.getByRole("link", { name: "Dashboard" }).click();
  await expect(main(page)).toContainText("৳ 1,20,000.00");
  await expect(main(page)).toContainText("USD: $200.50");
  await expect(main(page).getByLabel("Done", { exact: true })).toHaveCount(3);

  await page.getByRole("link", { name: "Accounts", exact: true }).click();
  // Rows sit flush in their card.
  await expect(page.getByRole("main").locator("ul").first().locator("..")).toHaveCSS(
    "padding",
    "0px",
  );
  await expect(page.getByRole("heading", { level: 2 })).toHaveText([
    "Bank account",
    "Credit card",
    "Savings",
  ]);
});

test("the form explains what is wrong", async ({ browser }) => {
  const page = await freshUser(browser, "acc-invalid@example.test");
  await page.goto("/accounts/new");
  const submit = page.getByRole("button", { name: "Add account" });

  await submit.click();
  await expect(main(page)).toContainText("Give the account a name");
  await expect(main(page)).toContainText("Choose a type");

  await fill(page, { name: "Cash", type: "cash", amount: "1,5" });
  // A future day cannot be chosen at all.
  await page.getByRole("button", { name: /^As of date/ }).click();
  const calendar = page.getByRole("dialog", { name: "Choose: As of date" });
  // On the last day of a month tomorrow is not shown at all; on other days it is disabled.
  const day = (offset: number) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(
      Date.now() + offset * 86_400_000,
    );
  await expect(calendar.locator(`[data-day="${day(0)}"] button`)).toBeEnabled();
  await expect(calendar.locator(`[data-day="${day(1)}"] button:enabled`)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await submit.click();
  await expect(main(page)).toContainText("Check the comma placement");

  await add(page, { name: "Cash", type: "cash" });
  await page.goto("/accounts/new");
  await fill(page, { name: "cash", type: "cash" });
  await submit.click();
  await expect(main(page)).toContainText("You already have an account with this name");
  await expect(page.getByLabel("Account name")).toHaveValue("cash");

  await page.route("**/api/v1/accounts", (route) => route.abort());
  await submit.click();
  await expect(main(page).getByRole("alert")).toContainText("Could not reach");
});

test("edit, archive, restore and delete", async ({ browser }) => {
  const page = await freshUser(browser, "acc-edit@example.test");
  await add(page, { name: "Home loan", type: "loan", amount: "1000" });

  await page.getByRole("link", { name: "Edit" }).click();
  await expect(page.getByLabel("Amount you owe")).toHaveValue("1000.00");
  await expect(page.getByLabel("Currency")).toBeDisabled();
  await page.getByLabel("Account name").fill("Car loan");
  await page.getByLabel("Amount you owe").fill("750.25");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Car loan" })).toBeVisible();
  await expect(main(page)).toContainText("-৳ 750.25");

  // Cancelling the question changes nothing.
  await page.getByRole("button", { name: "Archive" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("alertdialog")).toBeHidden();
  await expect(main(page)).not.toContainText("This account is archived");

  await page.getByRole("button", { name: "Archive" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Archive" }).click();
  await expect(main(page)).toContainText("This account is archived");
  await page.getByRole("link", { name: "Back to accounts" }).click();
  await expect(main(page)).toContainText("All your accounts are archived");
  await page.getByRole("link", { name: "Show archived (1)" }).click();
  await page.getByRole("link", { name: /Car loan/ }).click();
  await page.getByRole("button", { name: "Restore" }).click();
  await expect(main(page)).not.toContainText("This account is archived");

  await page.getByRole("button", { name: "Delete" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("alertdialog")).toBeHidden();
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/accounts$/);
  await expect(main(page)).toContainText("No accounts yet");
});

test("another user cannot open your account", async ({ browser }) => {
  const owner = await freshUser(browser, "acc-owner@example.test");
  await add(owner, { name: "Secret savings", type: "savings", amount: "99" });
  const address = owner.url();

  const other = await freshUser(browser, "acc-other@example.test");
  for (const url of [address, `${address}/edit`, "/accounts/not-an-id"]) {
    await other.goto(url);
    await expect(other.getByRole("heading", { name: "Account not found" })).toBeVisible();
    await expect(other.getByText("Secret savings")).toHaveCount(0);
  }
});

const sizes = {
  mobile: { width: 375, height: 740 },
  tablet: { width: 820, height: 1000 },
  desktop: { width: 1280, height: 800 },
};

for (const colorScheme of ["light", "dark"] as const) {
  for (const [size, viewport] of Object.entries(sizes)) {
    test(`account screens are accessible and fit: ${size}, ${colorScheme}`, async ({ browser }) => {
      const page = await freshUser(browser, `acc-${size}-${colorScheme}@example.test`, {
        viewport,
        colorScheme,
      });
      await expectSound(page);
      await page.goto("/accounts/new");
      await expectSound(page);
      // Longest name and a very large negative amount are the hardest to fit.
      await add(page, { name: "W".repeat(60), type: "loan", amount: "90000000000000000" });
      await expectSound(page);
      await page.getByRole("button", { name: "Delete" }).click();
      await expectSound(page);
      await page.keyboard.press("Escape");
      const address = page.url();
      for (const url of ["/accounts", "/dashboard", `${address}/edit`]) {
        await page.goto(url);
        await expectSound(page);
      }
    });
  }
}
