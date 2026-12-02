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

test("creating a client stores it and opens the profile", async ({ page }) => {
  const name = `E2E Client ${Date.now()}`;
  await page.goto("/clients/new");
  await page.getByLabel("Contact name *").fill(name);
  await page.getByLabel("Company").fill("E2E Studio");
  await page.getByLabel("Email").fill(`e2e-${Date.now()}@example.com`);
  await page.getByRole("button", { name: "Add client" }).click();

  await expect(page).toHaveURL(/\/clients\/[0-9a-f-]{36}/);
  await expect(page.getByRole("heading", { name })).toBeVisible();
});

test("the invoice list renders real rows with balances", async ({ page }) => {
  await page.goto("/invoices");
  await expect(page.getByRole("heading", { name: "Invoices" })).toBeVisible();
  await expect(page.getByText(/INV-\d{4}-\d{4}/).first()).toBeVisible();
});

test("an invoice PDF downloads as a real PDF", async ({ page }) => {
  await page.goto("/invoices");
  await page.getByText(/INV-\d{4}-\d{4}/).first().click();
  await page.waitForURL(/\/invoices\/[0-9a-f-]{36}/);

  const id = page.url().split("/").pop();
  const response = await page.request.get(`/api/pdf/invoice/${id}`);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("application/pdf");
  const body = await response.body();
  expect(body.subarray(0, 5).toString()).toBe("%PDF-");
});

test("knowledge base listing opens an article", async ({ page }) => {
  await page.goto("/knowledge");
  await expect(page.getByRole("heading", { name: "Knowledge base" })).toBeVisible();
  await page.locator('a[href^="/knowledge/"]').first().click();
  await expect(page).toHaveURL(/\/knowledge\/[a-z0-9-]+/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("integrations page exposes webhooks and the email outbox", async ({ page }) => {
  await page.goto("/integrations");
  await expect(page.getByRole("heading", { name: "Integrations" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Delivery log" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Email outbox" })).toBeVisible();
});
