import { expect, test } from "@playwright/test";

const API = process.env.API_BASE_URL;

test.describe("REST API v1", () => {
  test.skip(!API, "Set API_BASE_URL to run the API suite against a running NestJS service");

  test("health is public and reports the driver", async ({ request }) => {
    const response = await request.get(`${API}/api/v1/health`);
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.ok).toBe(true);
    expect(["mongodb", "sqlite"]).toContain(body.driver);
  });

  test("business endpoints reject anonymous callers", async ({ request }) => {
    for (const path of ["/clients", "/invoices", "/reports"]) {
      const response = await request.get(`${API}${path}`);
      expect(response.status(), path).toBe(401);
    }
  });
});
