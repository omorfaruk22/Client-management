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

test("a timer starts, stops and lands in the entry list", async ({ page }) => {
  await page.goto("/time");
  await expect(page.getByRole("heading", { name: "Time tracking" })).toBeVisible();

  // A previous run may have left a timer open — close it first.
  const stopExisting = page.getByRole("button", { name: "Stop timer" });
  if (await stopExisting.isVisible().catch(() => false)) {
    await stopExisting.click();
    await expect(page.getByText("Timer stopped and the entry was saved.")).toBeVisible();
  }

  const work = `E2E timer ${Date.now()}`;
  await page.getByLabel("What are you working on?").fill(work);
  await page.getByRole("button", { name: "Start timer" }).click();

  await expect(page.getByText("Timer started.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Running timer" })).toBeVisible();
  // The running card and the table row both show the description.
  await expect(page.getByText(work).first()).toBeVisible();

  await page.getByRole("button", { name: "Stop timer" }).click();
  await expect(page.getByText("Timer stopped and the entry was saved.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Start a timer" })).toBeVisible();
  await expect(page.getByText(work).first()).toBeVisible();
});

test("time can be logged manually with an exact duration and value", async ({ page }) => {
  await page.goto("/time");

  const work = `E2E manual ${Date.now()}`;
  await page.getByLabel("Work", { exact: true }).fill(work);
  await page.getByLabel("Hours").fill("2");
  await page.getByLabel("Minutes").fill("30");
  await page.getByLabel("Hourly rate (BDT)").last().fill("1000");
  await page.getByRole("button", { name: "Log time" }).click();

  await expect(page.getByText("Time logged.")).toBeVisible();
  await expect(page.getByText(work).first()).toBeVisible();
  // 2h30m at 1,000.00 BDT/hour = 2,500.00 BDT, rendered from integer minor units.
  await expect(page.getByText(/BDT\s?2,500/).first()).toBeVisible();
  await expect(page.getByText("2h 30m").first()).toBeVisible();
});
