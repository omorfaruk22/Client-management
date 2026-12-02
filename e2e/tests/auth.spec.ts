import { expect, test } from "@playwright/test";

const EMAIL = process.env.E2E_EMAIL ?? "demo@clientdesk.app";
const PASSWORD = process.env.E2E_PASSWORD ?? "demo1234";

async function signIn(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/$|\/\?/);
}

test.describe("authentication", () => {
  test("a protected page sends a signed-out visitor to /login", async ({ page }) => {
    await page.context().clearCookies();
    await page.goto("/clients");
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  });

  test("wrong credentials show one generic error", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(EMAIL);
    await page.getByLabel("Password").fill("definitely-not-the-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("Those credentials don't match our records.")).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test("the demo account signs in and lands on the dashboard", async ({ page }) => {
    await signIn(page);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "Clients" }).first()).toBeVisible();
  });

  test("a signed-in user can open the notification centre", async ({ page }) => {
    await signIn(page);
    await page.goto("/notifications");
    await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible();
  });

  test("signing in issues a refresh token and the settings page lists the device", async ({ page }) => {
    await signIn(page);

    const cookies = await page.context().cookies();
    const refresh = cookies.find((cookie) => cookie.name === "cms_refresh");
    expect(refresh, "cms_refresh cookie should be set at sign-in").toBeTruthy();
    expect(refresh!.httpOnly).toBe(true);

    await page.goto("/settings");
    await expect(page.getByRole("heading", { name: "Active sessions" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign out of all other devices" })).toBeVisible();
    await expect(page.getByText(/Started .* expires /).first()).toBeVisible();
  });

  test("forgot-password never reveals whether an account exists", async ({ page }) => {
    await page.goto("/forgot-password");
    await page.getByLabel("Email").fill("nobody@example.com");
    await page.getByRole("button", { name: "Send reset link" }).click();
    await expect(page.getByText(/If that address has an account/)).toBeVisible();
  });
});
