import { expect, test } from "@playwright/test";
import { emailedLink, newClient, register } from "./helpers";

test("two people get separate vaults", async ({ browser }) => {
  const rahim = await newClient(browser);
  await register(rahim, "Rahim Uddin", "rahim@example.test");
  await expect(rahim.getByText("৳ 1,25,000.00")).toBeVisible();
  await expect(rahim.getByLabel("Vault name")).toHaveValue("");
  await rahim.getByLabel("Vault name").fill("Rahim's vault");
  await rahim.getByRole("button", { name: "Create vault" }).click();
  await expect(rahim).toHaveURL(/\/dashboard$/);
  await expect(rahim.getByText("Rahim's vault")).toBeVisible();
  await expect(rahim.getByText("৳ 0.00").first()).toBeVisible();

  const nimali = await newClient(browser);
  await register(nimali, "Nimali Perera", "nimali@example.test");
  await nimali.getByLabel("Base currency").selectOption("LKR");
  await nimali.getByLabel("Number format").selectOption("international");
  await nimali.getByLabel("Vault name").fill("Nimali's vault");
  await nimali.getByRole("button", { name: "Create vault" }).click();
  await expect(nimali.getByText("Nimali's vault")).toBeVisible();
  await expect(nimali.getByText("Rahim's vault")).toHaveCount(0);

  await nimali.goto("/settings");
  await expect(nimali.getByText("LKR")).toBeVisible();
});

test("password reset and sign out", async ({ browser }) => {
  const page = await newClient(browser);
  const email = "reset@example.test";
  await register(page, "Reset Person", email);
  await page.getByLabel("Vault name").fill("Home");
  await page.getByRole("button", { name: "Create vault" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/sign-in$/);

  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await page.goto(await emailedLink(email, /Reset/));
  await page.getByLabel("New password").fill("a brand new passphrase");
  await page.getByRole("button", { name: "Set new password" }).click();
  await expect(page.getByRole("status")).toContainText("Password changed");

  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("a brand new passphrase");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});
