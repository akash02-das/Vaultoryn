import { expect, type Page } from "@playwright/test";
import { createVault, expectSound, newClient, pickDate, register, test, choose } from "./helpers";

const headers = { origin: "http://localhost:3100" };
const main = (page: Page) => page.getByRole("main");
const list = (page: Page, name: string) => main(page).getByRole("list", { name, exact: true });
const rows = (page: Page, name: string) => list(page, name).getByRole("listitem");

const day = (offset: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(
    Date.now() + offset * 86_400_000,
  );

async function setUp(
  browser: Parameters<typeof newClient>[0],
  email: string,
  options: Parameters<typeof newClient>[1] = {},
) {
  const page = await newClient(browser, options);
  await register(page, "Planner", email);
  await createVault(page, "Household");
  const open = async (name: string, currency: string) => {
    const response = await page.request.post("/api/v1/accounts", {
      headers,
      data: { name, currency, type: "bank", openingBalance: "100000", openingDate: "2026-01-01" },
    });
    return (await response.json()).id as string;
  };
  const bank = await open("City Bank", "BDT");
  const dollars = await open("Dollars", "USD");
  const { categories } = await (await page.request.get("/api/v1/categories")).json();
  const id = (name: string) => categories.find((c: { name: string }) => c.name === name).id;
  const rule = async (data: object) => {
    const response = await page.request.post("/api/v1/recurring", {
      headers,
      data: {
        type: "expense",
        accountId: bank,
        categoryId: id("House rent"),
        amount: "25000",
        frequency: "weekly",
        startDate: day(-7),
        ...data,
      },
    });
    expect(response.status()).toBe(201);
    return (await response.json()).id as string;
  };
  return { page, rule, bank, dollars, id };
}

const spent = async (page: Page) =>
  (await (await page.request.get("/api/v1/transactions")).json()).transactions;

test("add a rule, then record, change, skip and undo", async ({ browser }) => {
  const { page } = await setUp(browser, "recurring@example.test");
  await page.goto("/recurring");
  await expect(main(page)).toContainText("No rules yet");
  await page.getByRole("link", { name: "Add rule" }).click();

  const dialog = page.getByRole("dialog", { name: "Add recurring rule" });
  await dialog.getByRole("button", { name: "Add rule" }).click();
  await expect(dialog).toContainText("Enter a name");
  await expect(dialog).toContainText("Choose an account");
  await expect(dialog).toContainText("Choose a category");

  await page.getByLabel("Name").fill("Rent");
  await choose(page.getByLabel("Account", { exact: true }), { label: "City Bank" });
  await choose(page.getByLabel("Category"), { label: "House rent" });
  await page.getByLabel("Amount (BDT)").fill("25,000");
  await choose(page.getByLabel("Repeats"), "weekly");
  await pickDate(page, "First date", day(-7));
  await page.getByRole("button", { name: "Add rule" }).click();

  await expect(page).toHaveURL(/\/recurring$/);
  await expect(rows(page, "Waiting for you")).toHaveCount(2);
  await expect(rows(page, "Waiting for you").first()).toContainText("Overdue");
  await expect(rows(page, "Coming up").first()).toContainText("৳ 25,000.00");
  await expect(rows(page, "Rules")).toContainText("Every week on");
  expect(await spent(page)).toHaveLength(0);

  // As it stands, on its due date.
  await page
    .getByRole("button", { name: /^Record Rent/ })
    .first()
    .click();
  await expect(page.getByText("Rent recorded")).toBeVisible();
  await expect(rows(page, "Waiting for you")).toHaveCount(1);
  expect(await spent(page)).toMatchObject([{ date: day(-7), amount: "25000.00" }]);

  // With a different amount this time.
  await page
    .getByRole("button", { name: /^Change Rent/ })
    .first()
    .click();
  await page.getByLabel("Amount (BDT)").fill("0");
  await page.getByRole("button", { name: "Record this" }).click();
  await expect(main(page).getByRole("alert")).toContainText("above zero");
  await page.getByLabel("Amount (BDT)").fill("26000");
  await page.getByRole("button", { name: "Record this" }).click();
  await expect(main(page)).toContainText("Nothing is waiting");
  expect((await spent(page))[0]).toMatchObject({ date: day(0), amount: "26000.00" });

  const next = rows(page, "Coming up").first();
  const skipped = await next.getByRole("button", { name: /^Skip/ }).textContent();
  await next.getByRole("button", { name: /^Skip/ }).click();
  await expect(page.getByText("Rent skipped")).toBeVisible();
  await expect(main(page).getByRole("button", { name: skipped!, exact: true })).toHaveCount(0);

  await rows(page, "Rules").getByRole("link").click();
  await expect(rows(page, "History")).toHaveCount(3);
  await expect(rows(page, "History").first()).toContainText("Skipped");
  await rows(page, "History").first().getByRole("button", { name: /^Undo/ }).click();
  await expect(rows(page, "History").first()).toContainText("Waiting");

  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByLabel("Name").fill("Flat rent");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Flat rent");
  await page.getByRole("link", { name: "Back to recurring" }).click();
  await expect(rows(page, "Rules")).toContainText("Flat rent");

  await rows(page, "Rules").getByRole("link").click();
  await page.getByRole("button", { name: "Delete rule" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete rule" }).click();
  await expect(main(page)).toContainText("No rules yet");
  expect(await spent(page)).toHaveLength(2);
});

test("automatic rules, the dashboard panel, and transfers between currencies", async ({
  browser,
}) => {
  const { page, rule } = await setUp(browser, "recurring-auto@example.test");
  await page.goto("/dashboard");
  await expect(main(page)).toContainText("Nothing due");

  await page.getByRole("link", { name: "Recurring", exact: true }).last().click();
  await page.getByRole("link", { name: "Add rule" }).click();
  await page.getByLabel("Name").fill("Internet");
  await choose(page.getByLabel("Account", { exact: true }), { label: "City Bank" });
  await choose(page.getByLabel("Category"), { label: "Internet & mobile" });
  await page.getByLabel("Amount (BDT)").fill("1200");
  await page.getByLabel(/Record automatically/).check();
  await page.getByRole("button", { name: "Add rule" }).click();
  await expect(rows(page, "Rules")).toContainText("Automatic");
  await expect(main(page)).toContainText("Nothing is waiting");
  expect(await spent(page)).toMatchObject([{ date: day(0), amount: "1200.00" }]);

  await page.getByRole("link", { name: "Add rule" }).click();
  await choose(page.getByLabel("Type"), "transfer");
  await choose(page.getByLabel("From account"), { label: "Dollars" });
  await choose(page.getByLabel("To account"), { label: "City Bank" });
  await expect(page.getByLabel(/Record automatically/)).toBeDisabled();
  await page.getByLabel("Name").fill("Send home");
  await page.getByLabel("Amount (USD)").fill("100");
  await page.getByLabel("Usually received (BDT)").fill("12000");
  await page.getByRole("button", { name: "Add rule" }).click();

  // What arrived has to be looked at, so Record opens the details.
  await page.getByRole("button", { name: /^Record Send home/ }).click();
  await page.getByLabel("Amount received (BDT)").fill("12150");
  await page.getByRole("button", { name: "Record this" }).click();
  await expect(page.getByText("Send home recorded")).toBeVisible();

  await rule({ name: "Rent" });
  await page.goto("/dashboard");
  const panel = list(page, "Due and coming up");
  await expect(panel.getByRole("listitem").first()).toContainText("Rent");
  await panel
    .getByRole("button", { name: /^Record Rent/ })
    .first()
    .click();
  await expect(page.getByText("Rent recorded")).toBeVisible();
  await expect(panel.getByRole("button", { name: /^Record Rent/ })).toHaveCount(1);
});

test("another user cannot open your rule", async ({ browser }) => {
  const owner = await setUp(browser, "recurring-owner@example.test");
  const id = await owner.rule({ name: "Secret salary" });
  const other = await setUp(browser, "recurring-other@example.test");
  await other.page.goto(`/recurring/${id}`);
  await expect(main(other.page)).toContainText("Recurring rule not found");
  await expect(other.page.getByText("Secret salary")).toHaveCount(0);
  await other.page.goto("/recurring");
  await expect(main(other.page)).toContainText("No rules yet");
});

const sizes = {
  mobile: { width: 375, height: 740 },
  tablet: { width: 820, height: 1000 },
  desktop: { width: 1280, height: 800 },
};

for (const colorScheme of ["light", "dark"] as const) {
  for (const [size, viewport] of Object.entries(sizes)) {
    test(`recurring screens are accessible and fit: ${size}, ${colorScheme}`, async ({
      browser,
    }) => {
      const { page, rule } = await setUp(browser, `recurring-${size}-${colorScheme}@example.test`, {
        viewport,
        colorScheme,
      });
      const id = await rule({
        name: "Rent for the flat with a rather long name that has to wrap",
        amount: "12345678.90",
      });
      const shot = async (name: string) => {
        await expectSound(page);
        await page.screenshot({
          path: `test-results/shots/${name}-${size}-${colorScheme}.png`,
          fullPage: true,
        });
      };
      await page.goto("/dashboard");
      await expect(list(page, "Due and coming up")).toBeVisible();
      await shot("recurring-dashboard");
      await page.goto("/recurring");
      await expect(rows(page, "Waiting for you")).toHaveCount(2);
      await shot("recurring");
      await page
        .getByRole("button", { name: /^Change/ })
        .first()
        .click();
      await shot("recurring-change");
      await page.goto("/recurring/new");
      await expect(page.getByLabel("Name")).toBeEnabled();
      await shot("recurring-new");
      await page.goto(`/recurring/${id}`);
      await page.getByRole("button", { name: "Edit", exact: true }).click();
      await expect(page.getByLabel("Name")).toBeEnabled();
      await shot("recurring-edit");
    });
  }
}
