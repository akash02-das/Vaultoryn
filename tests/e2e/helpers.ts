import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test as base, type Browser, type Locator, type Page } from "@playwright/test";

const outbox = ".data/e2e-mail";
export const PASSWORD = "correct horse battery";

let clients = 0;
const open: Page[] = [];

/** Closes a test's browsers when it ends. Left open, they pile up and slow later tests. */
export const test = base.extend<{ closeClients: void }>({
  closeClients: [
    async ({}, use) => {
      await use();
      await Promise.all(open.splice(0).map((page) => page.context().close()));
    },
    { auto: true },
  ],
});

/** A separate browser with its own client address, so tests do not share a rate limit. */
export async function newClient(
  browser: Browser,
  options: Parameters<Browser["newContext"]>[0] = {},
) {
  clients += 1;
  const context = await browser.newContext({
    ...options,
    extraHTTPHeaders: { "x-forwarded-for": `192.0.2.${clients + Math.floor(Math.random() * 200)}` },
  });
  const page = await context.newPage();
  open.push(page);
  return page;
}

export async function emailedLink(to: string, subject: RegExp) {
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

/** Ends on the onboarding screen. */
export async function register(page: Page, name: string, email: string) {
  await page.goto("/sign-up");
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("status")).toContainText("verification link");
  await page.goto(await emailedLink(email, /Verify/));
  await expect(page).toHaveURL(/\/onboarding$/);
}

export async function createVault(page: Page, name: string) {
  await page.getByLabel("Vault name").fill(name);
  await page.getByRole("button", { name: "Create vault" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

export async function signIn(page: Page, email: string) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** Automated WCAG A and AA checks, plus no sideways scrolling. */
export async function expectSound(page: Page) {
  await expect(page.locator("h1")).toBeVisible();
  // After in-app navigation the title can arrive a moment after the heading.
  await expect(page).toHaveTitle(/Vaultoryn/);
  // Judge colours once dialogs and messages have finished fading in.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForTimeout(100);
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => {})),
    ),
  );
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(" ")}`)).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, "horizontal overflow").toBeLessThanOrEqual(0);
}

/** Picks a day in the calendar, the way a person would. */
export async function pickDate(page: Page, label: string, iso: string) {
  await page.getByRole("button", { name: new RegExp(`^${label}`) }).click();
  const calendar = page.getByRole("dialog", { name: `Choose: ${label}` });
  const [year, month] = iso.split("-").map(Number);
  await calendar.getByRole("combobox", { name: /year/i }).selectOption(String(year));
  await calendar.getByRole("combobox", { name: /month/i }).selectOption(String(month! - 1));
  await calendar.locator(`[data-day="${iso}"] button, button[data-day="${iso}"]`).first().click();
  await expect(calendar).toBeHidden();
}

/** Picks from a dropdown or a searchable list, the way a person would. */
export async function choose(field: Locator, option: string | { label: string }) {
  const page = field.page();
  await field.click();
  const item =
    typeof option === "string"
      ? page.locator(`[role="option"][data-option="${option}"]`)
      : page.getByRole("option", { name: option.label, exact: true });
  await item.click();
  // The list is named after its field, so wait for it to finish leaving.
  await expect(page.locator("[data-radix-popper-content-wrapper]")).toHaveCount(0);
}
