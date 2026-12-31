import { expect, type Browser, type Page } from "@playwright/test";
import { createVault, expectSound, newClient, register, test, choose } from "./helpers";

async function freshUser(
  browser: Browser,
  email: string,
  options: Parameters<typeof newClient>[1] = {},
  keepDefaults = false,
) {
  const page = await newClient(browser, options);
  await register(page, "Category Tester", email);
  await createVault(page, "Categories");
  if (!keepDefaults) await deleteAll(page);
  await page.goto("/settings/categories");
  return page;
}

/** Empties the vault of its default categories, through the same API the app uses. */
async function deleteAll(page: Page) {
  const { categories } = await (await page.request.get("/api/v1/categories")).json();
  for (const { id } of categories) {
    const response = await page.request.delete(`/api/v1/categories/${id}`, {
      headers: { origin: "http://localhost:3100" },
    });
    expect(response.status()).toBe(204);
  }
}

const main = (page: Page) => page.getByRole("main");
const rows = (page: Page) => main(page).getByRole("listitem");

async function add(page: Page, name: string) {
  await page.getByRole("link", { name: "Add category" }).click();
  await page.getByLabel("Category name").fill(name);
  await page.getByRole("button", { name: "Add category" }).click();
  await expect(rows(page).filter({ hasText: name })).toBeVisible();
}

test("a new vault has default categories, which can be deleted and added back", async ({
  browser,
}) => {
  const page = await freshUser(browser, "cat-defaults@example.test", {}, true);
  await expect(rows(page)).toHaveCount(13);
  await page.getByRole("link", { name: "Income", exact: true }).click();
  await expect(rows(page)).toHaveCount(6);

  await page.getByRole("link", { name: "Edit Salary" }).click();
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(rows(page)).toHaveCount(5);

  await page.route("**/api/v1/categories/defaults", (route) => route.abort());
  await page.getByRole("button", { name: "Add default categories" }).click();
  await expect(main(page).getByRole("alert")).toContainText("Could not reach");
  await page.unroute("**/api/v1/categories/defaults");

  await page.getByRole("button", { name: "Add default categories" }).click();
  await expect(rows(page)).toHaveCount(6);
  await expect(rows(page).filter({ hasText: "Salary" })).toBeVisible();
});

test("build a category tree from nothing", async ({ browser }) => {
  const page = await freshUser(browser, "cat-build@example.test");
  await expect(main(page)).toContainText("No expense categories");

  await page.getByRole("link", { name: "Add category" }).click();
  await page.getByLabel("Category name").fill("Food");
  // The radios are visually hidden, so choose them the way a user does: by their tile.
  await page.getByTitle("utensils").click();
  await page.getByTitle("orange").click();
  await expect(page.getByRole("radio", { name: "orange" })).toBeChecked();
  await page.getByRole("button", { name: "Add category" }).click();

  await page.getByRole("link", { name: "Add subcategory to Food" }).click();
  await expect(page.getByLabel("Inside")).not.toHaveAttribute("data-value", "");
  // A subcategory starts with its parent's look.
  await expect(page.getByRole("radio", { name: "orange" })).toBeChecked();
  await page.getByLabel("Category name").fill("Groceries");
  await page.getByRole("button", { name: "Add category" }).click();
  await add(page, "Transport");
  await expect(rows(page)).toHaveText(["Food", "Groceries", "Transport"]);

  await page.getByRole("link", { name: "Income", exact: true }).click();
  await expect(main(page)).toContainText("No income categories");
  await add(page, "Salary");
  await expect(rows(page)).toHaveText(["Salary"]);

  await page.getByRole("link", { name: "Dashboard" }).click();
  await expect(main(page).getByLabel("Done", { exact: true })).toHaveCount(2);
});

test("reorder with the keyboard", async ({ browser }) => {
  const page = await freshUser(browser, "cat-order@example.test");
  for (const name of ["One", "Two", "Three"]) await add(page, name);

  const up = page.getByRole("button", { name: "Move Three up" });
  await up.focus();
  await page.keyboard.press("Enter");
  await expect(rows(page)).toHaveText(["One", "Three", "Two"]);
  await expect(up).toBeFocused();
  await expect(main(page).getByRole("list")).toHaveAttribute("aria-busy", "false");
  await page.keyboard.press("Enter");
  await expect(rows(page)).toHaveText(["Three", "One", "Two"]);
  await expect(up).toHaveAttribute("aria-disabled", "true");

  await page.reload();
  await expect(rows(page)).toHaveText(["Three", "One", "Two"]);

  await page.route("**/api/v1/categories/order", (route) => route.abort());
  await page.getByRole("button", { name: "Move Three down" }).click();
  await expect(main(page).getByRole("alert")).toContainText("Could not reach");
  await expect(rows(page)).toHaveText(["Three", "One", "Two"]);
});

test("edit, move, archive, restore and delete", async ({ browser }) => {
  const page = await freshUser(browser, "cat-edit@example.test");
  await add(page, "Home");
  await add(page, "Rent");

  await add(page, "Bills");
  await page.getByRole("link", { name: "Add category" }).click();
  await page.getByLabel("Category name").fill("bills");
  await page.getByRole("button", { name: "Add category" }).click();
  await expect(page.getByRole("dialog")).toContainText("already has this name");
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Discard" }).click();

  await page.getByRole("link", { name: "Edit Rent" }).click();
  await page.getByLabel("Category name").fill("House rent");
  await choose(page.getByLabel("Inside"), { label: "Home" });
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(rows(page)).toHaveText(["Home", "House rent", "Bills"]);

  // A parent cannot move, and cannot be deleted while it has children.
  await page.getByRole("link", { name: "Edit Home" }).click();
  await expect(page.getByLabel("Inside")).toBeDisabled();
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("subcategories first");
  // Saving it unchanged keeps it at the top level.
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(rows(page)).toHaveText(["Home", "House rent", "Bills"]);

  await page.getByRole("link", { name: "Edit Home" }).click();
  await page.getByRole("button", { name: "Archive" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Archive" }).click();
  await expect(rows(page)).toHaveText(["Bills"]);
  await page.getByRole("link", { name: "Show archived (2)" }).click();
  await page.getByRole("link", { name: "Edit Home" }).click();
  await expect(page.getByRole("dialog")).toContainText("This category is archived");
  await page.getByRole("button", { name: "Restore" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(rows(page)).toHaveText(["Home", "House rent", "Bills"]);

  await page.getByRole("link", { name: "Edit House rent" }).click();
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(rows(page)).toHaveText(["Home", "Bills"]);
});

test("another user cannot open your category", async ({ browser }) => {
  const owner = await freshUser(browser, "cat-owner@example.test");
  await add(owner, "Private hobby");
  const link = owner.getByRole("link", { name: "Edit Private hobby" });
  await expect(link).toHaveAttribute("href", /categories\/[0-9a-f-]{36}$/);
  const address = (await link.getAttribute("href"))!;

  const other = await freshUser(browser, "cat-other@example.test");
  for (const url of [address, "/settings/categories/not-an-id"]) {
    await other.goto(url);
    await expect(other.getByRole("heading", { name: "Category not found" })).toBeVisible();
    await expect(other.getByText("Private hobby")).toHaveCount(0);
  }
});

const sizes = {
  mobile: { width: 375, height: 740 },
  tablet: { width: 820, height: 1000 },
  desktop: { width: 1280, height: 800 },
};

for (const colorScheme of ["light", "dark"] as const) {
  for (const [size, viewport] of Object.entries(sizes)) {
    test(`category screens are accessible and fit: ${size}, ${colorScheme}`, async ({
      browser,
    }) => {
      const page = await freshUser(browser, `cat-${size}-${colorScheme}@example.test`, {
        viewport,
        colorScheme,
      });
      await expectSound(page);
      await page.goto("/settings/categories/new");
      await expectSound(page);
      await page.goto("/settings/categories");
      // The longest name, without spaces, is the hardest to fit beside the buttons.
      await add(page, "W".repeat(40));
      await page.getByRole("link", { name: /Add subcategory to/ }).click();
      await page.getByLabel("Category name").fill("M".repeat(40));
      await page.getByRole("button", { name: "Add category" }).click();
      await expect(rows(page)).toHaveCount(2);
      await expectSound(page);
      await page.getByRole("link", { name: /^Edit M/ }).click();
      await expectSound(page);
      await page.goto("/settings");
      await expectSound(page);
    });
  }
}
