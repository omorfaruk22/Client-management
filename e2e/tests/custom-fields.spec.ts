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

test("a custom field appears on the client form and is saved with the record", async ({
  page,
}) => {
  const label = `E2E licence ${Date.now()}`;
  const value = "BD-99123";

  await page.goto("/custom-fields");
  await expect(page.getByRole("heading", { name: "Custom fields" })).toBeVisible();

  // Clients is the first card, so its "Add field" button is the first one.
  await page.locator("#label-client").fill(label);
  await page.getByRole("button", { name: "Add field" }).first().click();
  await expect(page.getByText("Custom field added", { exact: false })).toBeVisible();
  await expect(page.getByText(label).first()).toBeVisible();

  await page.goto("/clients/new");
  await page.getByLabel("Contact name *").fill(`E2E custom ${Date.now()}`);
  await page.getByLabel(label, { exact: true }).fill(value);
  await page.getByRole("button", { name: "Add client" }).click();

  // Saved value is rendered on the record's detail page.
  await page.waitForURL(/\/clients\/[0-9a-f-]+$/);
  await expect(page.getByRole("heading", { name: "Custom fields" })).toBeVisible();
  await expect(page.getByText(label).first()).toBeVisible();
  await expect(page.getByText(value).first()).toBeVisible();
});

test("definition and answer errors are reported instead of silently dropped", async ({
  page,
}) => {
  await page.goto("/custom-fields");

  // A dropdown with a single option is rejected by the server.
  await page.locator("#label-project").fill(`E2E tier ${Date.now()}`);
  await page.locator("#type-project").selectOption("select");
  await page.locator("#options-project").fill("Only one");
  await page.getByRole("button", { name: "Add field" }).nth(1).click();
  await expect(page.getByText("A dropdown needs at least two options.")).toBeVisible();

  // The form-side banner names the field that failed validation.
  await page.goto("/clients/new?error=custom&fields=VAT%20number");
  await expect(page.getByText("Please check these custom fields: VAT number.")).toBeVisible();
});
