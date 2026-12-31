import { expect, type Page } from "@playwright/test";
import { createVault, expectSound, newClient, pickDate, register, test, choose } from "./helpers";

const headers = { origin: "http://localhost:3100" };
const main = (page: Page) => page.getByRole("main");
const list = (page: Page, name: string) => main(page).getByRole("list", { name, exact: true });
const card = (page: Page, name: string) =>
  list(page, "Goals").getByRole("listitem").filter({ hasText: name });

const nextYear = () => `${new Date().getFullYear() + 1}-12-31`;

async function setUp(
  browser: Parameters<typeof newClient>[0],
  email: string,
  options: Parameters<typeof newClient>[1] = {},
) {
  const page = await newClient(browser, options);
  await register(page, "Saver", email);
  await createVault(page, "Household");
  const open = async (name: string, type: string, currency = "BDT") => {
    const response = await page.request.post("/api/v1/accounts", {
      headers,
      data: { name, type, currency, openingBalance: "20000", openingDate: "2026-01-01" },
    });
    return (await response.json()).id as string;
  };
  const bank = await open("City Bank", "bank");
  const pot = await open("Savings pot", "savings");
  await open("Card", "credit_card");
  const goal = async (data: object) => {
    const response = await page.request.post("/api/v1/goals", {
      headers,
      data: { targetAmount: "120000", currency: "BDT", targetDate: nextYear(), ...data },
    });
    expect(response.status()).toBe(201);
    return (await response.json()).id as string;
  };
  return { page, goal, bank, pot, open };
}

test("add a goal, set money aside, take some back, archive and delete", async ({ browser }) => {
  const { page } = await setUp(browser, "goals@example.test");
  await page.goto("/dashboard");
  await page.getByRole("link", { name: "Set a goal" }).click();
  await expect(main(page)).toContainText("No goals yet");
  await page.getByRole("link", { name: "Add goal" }).click();

  const dialog = page.getByRole("dialog", { name: "Add goal" });
  await dialog.getByRole("button", { name: "Add goal" }).click();
  await expect(dialog).toContainText("Enter a name");
  await expect(dialog).toContainText("Enter a valid amount");

  await page.getByLabel("Name", { exact: true }).fill("Laptop");
  await page.getByLabel("Target amount (BDT)").fill("1,20,000");
  await pickDate(page, "Target date", nextYear());
  // A card is a debt, so it is not offered.
  await page.getByLabel("Saved in an account?").click();
  await expect(page.getByRole("option").first()).toBeVisible();
  await expect(page.getByRole("option", { name: /Card/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Add goal" }).click();

  await expect(page).toHaveURL(/\/goals$/);
  await expect(card(page, "Laptop")).toContainText("৳ 0.00 of ৳ 1,20,000.00");
  await expect(card(page, "Laptop")).toContainText("a month");
  await expect(main(page).getByRole("region", { name: "This month" })).toBeVisible();

  await card(page, "Laptop").getByRole("link", { name: "Laptop" }).click();
  await page.getByRole("button", { name: "Save entry" }).click();
  await expect(main(page)).toContainText("Enter a valid amount");
  await page.getByLabel("Amount (BDT)", { exact: true }).fill("30000");
  await page.getByLabel("Note (optional)").fill("Bonus");
  await page.getByRole("button", { name: "Save entry" }).click();
  await expect(main(page)).toContainText("৳ 30,000.00 of ৳ 1,20,000.00");
  await expect(main(page)).toContainText("done for this month");
  await expect(list(page, "Entries")).toContainText("Bonus");

  await choose(page.getByLabel("What happened"), "take");
  await page.getByLabel("Amount (BDT)", { exact: true }).fill("50000");
  await page.getByRole("button", { name: "Save entry" }).click();
  await expect(main(page)).toContainText("more than has been saved");
  await page.getByLabel("Amount (BDT)", { exact: true }).fill("10000");
  await page.getByRole("button", { name: "Save entry" }).click();
  await expect(main(page)).toContainText("৳ 20,000.00 of ৳ 1,20,000.00");

  await list(page, "Entries")
    .getByRole("listitem")
    .filter({ hasText: "-৳ 10,000.00" })
    .getByRole("button", { name: "Remove" })
    .click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
  await expect(main(page)).toContainText("৳ 30,000.00 of ৳ 1,20,000.00");

  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill("Work laptop");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Work laptop");

  await page.getByRole("button", { name: "Archive" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Archive" }).click();
  await expect(main(page)).toContainText("Archived");
  await page.getByRole("link", { name: "Back to goals" }).click();
  await expect(main(page)).toContainText("No goals yet");
  await page.getByRole("button", { name: "Show archived (1)" }).click();
  await list(page, "Archived goals").getByRole("link", { name: "Work laptop" }).click();

  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/goals$/);
  await expect(main(page)).not.toContainText("archived");
});

test("a goal follows its account, and transfers move it on", async ({ browser }) => {
  const { page, goal, bank, pot } = await setUp(browser, "goals-linked@example.test");
  const id = await goal({ name: "Trip", accountId: pot, targetAmount: "40000" });
  await page.goto(`/goals/${id}`);
  await expect(main(page)).toContainText("৳ 20,000.00 of ৳ 40,000.00");
  await expect(page.getByRole("button", { name: "Save entry" })).toHaveCount(0);

  await page.getByRole("link", { name: "Transfer money into the account" }).click();
  await choose(page.getByLabel("From"), bank);
  await page.getByLabel("Amount (BDT)", { exact: true }).fill("20000");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(main(page)).toContainText("৳ 40,000.00 of ৳ 40,000.00");

  await page.goto("/dashboard");
  // Reached goals make way for those still open.
  await expect(main(page)).toContainText("Every goal is reached");
  await page.getByRole("link", { name: "All goals" }).click();
  await expect(card(page, "Trip")).toContainText("Reached");
});

test("another user cannot open your goal", async ({ browser }) => {
  const owner = await setUp(browser, "goals-owner@example.test");
  const id = await owner.goal({ name: "Secret house" });
  const other = await setUp(browser, "goals-other@example.test");
  await other.page.goto(`/goals/${id}`);
  await expect(main(other.page)).toContainText("Goal not found");
  await expect(other.page.getByText("Secret house")).toHaveCount(0);
  await other.page.goto("/goals");
  await expect(main(other.page)).toContainText("No goals yet");
});

const sizes = {
  mobile: { width: 375, height: 740 },
  tablet: { width: 820, height: 1000 },
  desktop: { width: 1280, height: 800 },
};

for (const colorScheme of ["light", "dark"] as const) {
  for (const [size, viewport] of Object.entries(sizes)) {
    test(`goal screens are accessible and fit: ${size}, ${colorScheme}`, async ({ browser }) => {
      const { page, goal, pot, open } = await setUp(
        browser,
        `goals-${size}-${colorScheme}@example.test`,
        { viewport, colorScheme },
      );
      const id = await goal({
        name: "A down payment on a flat, with a long name that has to wrap",
        targetAmount: "123456789.50",
      });
      await goal({ name: "Trip", accountId: pot, targetAmount: "10000", targetDate: null });
      // No rate is known for this one.
      await goal({ name: "Dirhams", accountId: await open("Dubai", "bank", "AED") });
      await page.request.post(`/api/v1/goals/${id}/contributions`, {
        headers,
        data: { amount: "5000000", notes: "First instalment" },
      });
      const shot = async (name: string) => {
        await expectSound(page);
        await page.screenshot({
          path: `test-results/shots/${name}-${size}-${colorScheme}.png`,
          fullPage: true,
        });
      };
      await page.goto("/goals");
      await expect(card(page, "Trip")).toContainText("Reached");
      await shot("goals");
      await page.goto(`/goals/${id}`);
      await expect(list(page, "Entries")).toBeVisible();
      await shot("goals-detail");
      await page.getByRole("button", { name: "Edit", exact: true }).click();
      await expect(page.getByLabel("Name", { exact: true })).toBeEnabled();
      await shot("goals-edit");
      await page.goto("/goals/new");
      await expect(page.getByLabel("Name", { exact: true })).toBeEnabled();
      await shot("goals-new");
      await page.goto("/dashboard");
      await expect(list(page, "Savings goals")).toBeVisible();
      await shot("goals-dashboard");
    });
  }
}
