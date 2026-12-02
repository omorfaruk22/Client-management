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

test("a campaign is created, queued and shows up in the delivery log", async ({ page }) => {
  const name = `E2E Campaign ${Date.now()}`;

  await page.goto("/campaigns");
  await expect(page.getByRole("heading", { name: "Campaigns" })).toBeVisible();

  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Message").first().fill("Hi {{first_name}}, this is a delivery test.");
  await page.getByRole("button", { name: "Save draft" }).click();

  // Draft saved and listed.
  await expect(page.getByText("Campaign saved as a draft.")).toBeVisible();
  await expect(page.getByText(name)).toBeVisible();

  // Send it: without RESEND_API_KEY every message must stay queued, never "sent".
  await page.getByRole("button", { name: "Send campaign" }).first().click();
  await expect(page.getByText(/Queued \d+ message\(s\)/)).toBeVisible();
  await expect(page.getByText(/still queued/)).toBeVisible();

  // The delivery log records the queued messages (never "sent" without a provider).
  await expect(page.getByRole("heading", { name: "Delivery log" })).toBeVisible();
  await expect(page.getByText("queued").first()).toBeVisible();
});

test("a single test message is queued and reports its status", async ({ page }) => {
  await page.goto("/campaigns");

  const card = page.locator("section", { hasText: "Send one message" });
  await card.getByLabel("To").fill("+8801700000000");
  await card.getByLabel("Channel").selectOption("sms");
  await card.getByLabel("Message").fill("ClientDesk signal test");
  await page.getByRole("button", { name: "Queue message" }).click();

  await expect(page.getByText(/Test message recorded with status/)).toBeVisible();
  await expect(page.getByText(/no credentials yet/)).toBeVisible();
});
