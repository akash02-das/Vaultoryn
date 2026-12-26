import { expect } from "@playwright/test";
import { createVault, expectSound, newClient, register, signIn, test } from "./helpers";

const sizes = {
  mobile: { width: 375, height: 740 },
  tablet: { width: 820, height: 1000 },
  desktop: { width: 1280, height: 800 },
};

for (const colorScheme of ["light", "dark"] as const) {
  for (const [size, viewport] of Object.entries(sizes)) {
    test(`every screen is accessible and fits: ${size}, ${colorScheme}`, async ({ browser }) => {
      const page = await newClient(browser, { viewport, colorScheme });
      for (const url of ["/sign-in", "/sign-up", "/forgot-password", "/reset-password"]) {
        await page.goto(url);
        await expectSound(page);
      }
      await register(page, "Layout Tester", `${size}-${colorScheme}@example.test`);
      await expectSound(page);
      // The longest allowed name, without spaces, is the worst case for the header.
      await createVault(page, "W".repeat(60));
      const signOut = await page
        .getByRole("button", { name: "Sign out", exact: true })
        .boundingBox();
      expect(signOut!.height, "button label must not wrap").toBeLessThanOrEqual(40);
      await expectSound(page);
      await page.getByRole("link", { name: "Settings" }).click();
      await expect(page).toHaveURL(/\/settings$/);
      await expectSound(page);
    });
  }
}

test("tablet shows an icon sidebar, desktop shows labels", async ({ browser }) => {
  const page = await newClient(browser, { viewport: sizes.tablet });
  await register(page, "Tablet", "sidebar@example.test");
  await createVault(page, "Sidebar");
  const sidebar = page.locator("aside");
  expect((await sidebar.boundingBox())!.width).toBeLessThan(100);
  await page.setViewportSize(sizes.desktop);
  expect((await sidebar.boundingBox())!.width).toBeGreaterThan(200);
});

test("the vault is created through the API, with validation", async ({ browser }) => {
  const page = await newClient(browser);
  await register(page, "Api User", "api-ui@example.test");

  await page.getByRole("button", { name: "Create vault" }).click();
  await expect(page.getByText("Give your vault a name")).toBeVisible();

  await page.getByLabel("Vault name").fill("Kept");
  await page.route("**/api/v1/vault", (route) => route.abort());
  await page.getByRole("button", { name: "Create vault" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Could not reach");
  await expect(page.getByLabel("Vault name")).toHaveValue("Kept");

  await page.unroute("**/api/v1/vault");
  const created = page.waitForResponse(
    (r) => r.url().endsWith("/api/v1/vault") && r.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Create vault" }).click();
  expect((await created).status()).toBe(201);
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("sign out on all devices ends the other session too", async ({ browser }) => {
  const email = "two-devices@example.test";
  const laptop = await newClient(browser);
  await register(laptop, "Two Devices", email);
  await createVault(laptop, "Shared");
  const phone = await newClient(browser, { viewport: sizes.mobile });
  await signIn(phone, email);
  await expect(phone).toHaveURL(/\/dashboard$/);

  await phone.goto("/settings");
  await phone.getByRole("button", { name: "Sign out on all devices" }).click();
  await expect(phone).toHaveURL(/\/sign-in$/);
  await laptop.reload();
  await expect(laptop).toHaveURL(/\/sign-in$/);
});

test("keyboard alone can sign in, and the theme choice persists", async ({ browser }) => {
  const email = "keyboard@example.test";
  const page = await newClient(browser, { colorScheme: "light" });
  await register(page, "Keyboard", email);
  await createVault(page, "Keys");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);

  await page.getByLabel("Email").focus();
  await page.keyboard.type(email);
  await page.keyboard.press("Tab");
  await page.keyboard.type("correct horse battery");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/dashboard$/);

  // A signed-in visitor has no use for the sign-in or sign-up forms.
  await page.goto("/sign-in");
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.getByRole("button", { name: /light and dark/ }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
});

test("a broken verification link is explained", async ({ browser }) => {
  const page = await newClient(browser);
  await page.goto("/api/auth/verify-email?token=junk&callbackURL=/onboarding");
  await expect(page).toHaveURL(/\/sign-in/);
  await expect(page.getByRole("main").getByRole("alert")).toContainText("invalid or has expired");
});

test("an unreachable server is reported on every account form", async ({ browser }) => {
  const page = await newClient(browser);
  await page.route("**/api/auth/**", (route) => route.abort());
  const forms = [
    { url: "/sign-in", button: "Sign in" },
    { url: "/sign-up", button: "Create account" },
    { url: "/forgot-password", button: "Send reset link" },
    { url: "/reset-password?token=abc", button: "Set new password" },
  ];
  for (const { url, button } of forms) {
    await page.goto(url);
    for (const label of ["Name", "Email", "Password", "New password"]) {
      const field = page.getByLabel(label, { exact: true });
      if (await field.count())
        await field.fill(label === "Email" ? "a@example.test" : "long enough pw");
    }
    await page.getByRole("button", { name: button }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Could not reach");
  }
});

test("sidebar switches to full at exactly 1200px", async ({ browser }) => {
  const page = await newClient(browser, { viewport: { width: 1199, height: 800 } });
  await register(page, "Edge", "breakpoint@example.test");
  await createVault(page, "Edge");
  await expect
    .poll(async () => (await page.locator("aside").boundingBox())!.width)
    .toBeLessThan(100);
  await page.setViewportSize({ width: 1200, height: 800 });
  await expect
    .poll(async () => (await page.locator("aside").boundingBox())!.width)
    .toBeGreaterThan(200);
});
