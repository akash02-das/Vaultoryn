import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const outbox = ".data/e2e-mail";
const password = "correct horse battery";

async function emailedLink(to: string, subject: RegExp) {
  let link = "";
  await expect
    .poll(() => {
      if (!existsSync(outbox)) return "";
      const mail = readdirSync(outbox)
        .sort()
        .map((file) => JSON.parse(readFileSync(path.join(outbox, file), "utf8")))
        .findLast((m) => m.to === to && subject.test(m.subject));
      return (link = mail?.text.match(/https?:\/\/\S+/)?.[0] ?? "");
    })
    .not.toBe("");
  return link;
}

async function register(page: Page, name: string, email: string) {
  await page.goto("/sign-up");
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("status")).toContainText("verification link");
  await page.goto(await emailedLink(email, /Verify/));
  await expect(page).toHaveURL(/\/onboarding$/);
}

test("two people get separate vaults", async ({ browser }) => {
  const rahim = await (await browser.newContext()).newPage();
  await register(rahim, "Rahim Uddin", "rahim@example.test");
  await expect(rahim.getByText("৳ 1,25,000.00")).toBeVisible();
  await expect(rahim.getByLabel("Vault name")).toHaveValue("");
  await rahim.getByLabel("Vault name").fill("Rahim's vault");
  await rahim.getByRole("button", { name: "Create vault" }).click();
  await expect(rahim).toHaveURL(/\/dashboard$/);
  await expect(rahim.getByText("Rahim's vault")).toBeVisible();
  await expect(rahim.getByText("৳ 0.00")).toBeVisible();

  const nimali = await (await browser.newContext()).newPage();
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

test("password reset and sign out", async ({ page }) => {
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
