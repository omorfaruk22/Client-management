import { expect, test } from "@playwright/test";

const EMAIL = process.env.E2E_EMAIL ?? "demo@clientdesk.app";
const PASSWORD = process.env.E2E_PASSWORD ?? "demo1234";

test.beforeEach(async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/$|\/\?/);
});

test("a retainer is created and running the job issues its first invoice", async ({
  page,
}) => {
  const name = `E2E retainer ${Date.now()}`;

  await page.goto("/invoices/recurring");
  await expect(page.getByRole("heading", { name: "Recurring invoices" })).toBeVisible();

  await page.getByLabel("Name *").fill(name);
  await page.getByLabel("Line 1 description").fill("Monthly retainer");
  await page.getByLabel("Line 1 rate").fill("1500");
  await page.getByRole("button", { name: "Create schedule" }).click();

  await expect(page.getByText("Schedule created", { exact: false })).toBeVisible();
  const row = page.locator("li", { hasText: name }).first();
  await expect(row).toContainText("Active");
  await expect(row).toContainText("Every month");

  // The start date defaults to today, so the first run must bill immediately.
  await page.getByRole("button", { name: "Run due now" }).click();
  await expect(page.getByText(/invoices? generated/)).toBeVisible();

  const sentCount = async () => {
    const text = await page.locator("li", { hasText: name }).first().innerText();
    return Number(text.match(/(\d+) sent/)?.[1] ?? "0");
  };
  const afterFirstRun = await sentCount();
  expect(afterFirstRun).toBeGreaterThanOrEqual(1);

  // Running again the same day is idempotent — nothing is billed twice.
  await page.getByRole("button", { name: "Run due now" }).click();
  await expect(page.getByText(/invoices? generated/)).toBeVisible();
  expect(await sentCount()).toBe(afterFirstRun);
});

test("a schedule can be paused and resumed from the list", async ({ page }) => {
  const name = `E2E pausable ${Date.now()}`;

  await page.goto("/invoices/recurring");
  await page.getByLabel("Name *").fill(name);
  await page.getByLabel("Line 1 description").fill("Support plan");
  await page.getByLabel("Line 1 rate").fill("500");
  await page.getByRole("button", { name: "Create schedule" }).click();
  await expect(page.getByText("Schedule created", { exact: false })).toBeVisible();

  const row = page.locator("li", { hasText: name }).first();
  await row.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByText("Schedule paused.")).toBeVisible();
  await expect(page.locator("li", { hasText: name }).first()).toContainText("Paused");

  await page.locator("li", { hasText: name }).first().getByRole("button", { name: "Resume" }).click();
  await expect(page.getByText("Schedule resumed.")).toBeVisible();
  await expect(page.locator("li", { hasText: name }).first()).toContainText("Active");
});
