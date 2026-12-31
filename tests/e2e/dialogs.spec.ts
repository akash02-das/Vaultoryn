import { expect, type Locator, type Page } from "@playwright/test";
import { choose, createVault, expectSound, newClient, register, test } from "./helpers";

const headers = { origin: "http://localhost:3100" };
const main = (page: Page) => page.getByRole("main");

async function freshUser(
  browser: Parameters<typeof newClient>[0],
  email: string,
  options: Parameters<typeof newClient>[1] = {},
) {
  const page = await newClient(browser, options);
  await register(page, "Dialogs", email);
  await createVault(page, "Dialogs");
  return page;
}

const addBank = (page: Page) =>
  page.request.post("/api/v1/accounts", {
    headers,
    data: {
      name: "City Bank",
      type: "bank",
      currency: "BDT",
      openingBalance: "1000",
      openingDate: "2026-01-01",
    },
  });

type Box = { x: number; y: number; width: number; height: number };

/** The list is wholly on screen and does not sit over the field that opened it. */
async function expectClear(page: Page, a: Box, list: Locator) {
  await expect(list).toBeVisible();
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))),
  );
  const b = (await list.boundingBox())!;
  const view = page.viewportSize()!;
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.y).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(view.width + 0.5);
  expect(b.y + b.height).toBeLessThanOrEqual(view.height + 0.5);
  const below = b.y >= a.y + a.height;
  const above = b.y + b.height <= a.y;
  expect(below || above, "the list covers its field").toBe(true);
  return below ? "below" : "above";
}

test("dropdowns and the account dialog with a keyboard", async ({ browser }) => {
  const page = await freshUser(browser, "dlg-keys@example.test");
  await page.goto("/accounts");
  await page.evaluate(() => Object.assign(window, { notReloaded: true }));
  const opener = main(page).getByRole("link", { name: "Add account" }).first();
  await opener.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Add account" });
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(/\/accounts$/);

  // A short list: opens under its field, and works with the arrow keys.
  const type = dialog.getByLabel("Type");
  await type.focus();
  const typeBox = (await type.boundingBox())!;
  await page.keyboard.press("Enter");
  expect(await expectClear(page, typeBox, page.getByRole("listbox"))).toBe("below");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("listbox")).toBeHidden();
  await expect(type).not.toHaveAttribute("data-value", "");
  await expect(type).toBeFocused();

  // A long list: it can be searched.
  const currency = dialog.getByLabel("Currency");
  const currencyBox = (await currency.boundingBox())!;
  await currency.press("Enter");
  const search = page.getByPlaceholder("Search…");
  await expect(search).toBeFocused();
  await expectClear(page, currencyBox, page.locator("[data-radix-popper-content-wrapper]"));
  await search.fill("zzzz");
  await expect(page.getByText("Nothing matches.")).toBeVisible();
  // Escape closes the list and leaves the dialog.
  await page.keyboard.press("Escape");
  await expect(search).toBeHidden();
  await expect(dialog).toBeVisible();
  await currency.press("Enter");
  await search.fill("sri lank");
  await expect(page.getByRole("option")).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(currency).toHaveAttribute("data-value", "LKR");
  await expect(currency).toBeFocused();
  await expect(search).toBeHidden();

  // Something was chosen, so closing asks first.
  await page.keyboard.press("Escape");
  const ask = page.getByRole("alertdialog", { name: "Discard changes?" });
  await ask.getByRole("button", { name: "Keep editing" }).click();
  await expect(dialog).toBeVisible();
  await expect(currency).toHaveAttribute("data-value", "LKR");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await ask.getByRole("button", { name: "Discard" }).click();
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();

  // Nothing typed, so nothing to ask.
  await opener.click();
  await expect(dialog.getByLabel("Account name")).toBeFocused();
  await expect(dialog.getByLabel("Currency")).toHaveAttribute("data-value", "BDT");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await opener.click();
  await expect(dialog).toBeVisible();
  await page.mouse.click(5, 5);
  await expect(dialog).toBeHidden();

  await opener.click();
  await dialog.getByRole("button", { name: "Add account" }).click();
  await expect(dialog).toContainText("Give the account a name");
  await dialog.getByLabel("Account name").fill("Pocket");
  await choose(dialog.getByLabel("Type"), "cash");

  // What the server refuses is shown, and the dialog stays.
  await page.route("**/api/v1/accounts", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({
          status: 500,
          json: { error: { code: "internal", message: "The server is having trouble." } },
        })
      : route.fallback(),
  );
  await dialog.getByRole("button", { name: "Add account" }).click();
  await expect(dialog).toContainText("The server is having trouble.");
  await expect(dialog.getByLabel("Account name")).toHaveValue("Pocket");
  await page.unroute("**/api/v1/accounts");

  await dialog.getByRole("button", { name: "Add account" }).click();
  await expect(dialog).toBeHidden();
  await expect(main(page).getByRole("link", { name: /Pocket/ })).toBeVisible();
  await expect(page.getByText("Account added")).toBeVisible();
  expect(await page.evaluate(() => "notReloaded" in window)).toBe(true);
});

test("a transaction is added and edited without leaving the list", async ({ browser }) => {
  const page = await freshUser(browser, "dlg-tx@example.test");
  await addBank(page);
  await page.goto("/transactions");

  await main(page).getByRole("link", { name: "Add transaction" }).first().click();
  const add = page.getByRole("dialog", { name: "Add transaction" });
  await add.getByLabel("Amount (BDT)").fill("250");
  await choose(add.getByLabel("Category"), { label: "Food" });
  await add.getByRole("button", { name: "Save", exact: true }).click();
  await expect(add).toBeHidden();
  const row = main(page).getByRole("link", { name: /Food/ });
  await expect(row).toContainText("250.00");

  await row.click();
  const edit = page.getByRole("dialog", { name: "Edit expense" });
  await edit.getByLabel("Amount (BDT)").fill("300");
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(edit).toBeHidden();
  await expect(row).toContainText("300.00");
  await expect(page).toHaveURL(/\/transactions$/);

  await row.click();
  await edit.getByRole("button", { name: "Delete" }).click();
  await expect(edit).toBeHidden();
  await expect(row).toBeHidden();
});

for (const [device, width, height] of [
  ["phone", 375, 667],
  ["tablet", 768, 1024],
  ["desktop", 1280, 800],
] as const) {
  test(`the dialog fits a ${device}`, async ({ browser }) => {
    const page = await freshUser(browser, `dlg-${device}@example.test`, {
      viewport: { width, height },
    });
    await addBank(page);
    await page.goto("/transactions");
    await main(page).getByRole("link", { name: "Add transaction" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Add transaction" });
    await expect(dialog.getByRole("button", { name: "Save", exact: true })).toBeInViewport();
    await expectSound(page);
    const box = (await dialog.boundingBox())!;
    if (device === "phone") {
      // A sheet from the bottom edge, as wide as the screen.
      expect(box.width).toBe(width);
      expect(Math.round(box.y + box.height)).toBe(height);
    } else {
      expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThan(2);
      expect(Math.abs(box.y + box.height / 2 - height / 2)).toBeLessThan(2);
    }
    await page.screenshot({ path: `test-results/shots/dialog-${device}.png` });

    const category = dialog.getByLabel("Category");
    const categoryBox = (await category.boundingBox())!;
    await category.click();
    await expectClear(page, categoryBox, page.locator("[data-radix-popper-content-wrapper]"));
    await page.screenshot({ path: `test-results/shots/dialog-${device}-list.png` });
  });
}
