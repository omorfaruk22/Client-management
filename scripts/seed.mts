/**
 * Seeds the workspace (system roles + the demo organisation) without going
 * through the browser. Idempotent — safe to run against a database that already
 * has data.
 *
 *   npx tsx scripts/seed.mts
 *
 * Used by `npm run seed` and by the CI smoke test, which needs a real account
 * to exercise POST /api/v1/auth/login.
 */
import { getStore } from "../src/lib/store";
import { DEMO_EMAIL, DEMO_PASSWORD, ensureDemoData } from "../src/lib/seed";

await ensureDemoData();

const store = await getStore();
const users = await store.all<{ id: string }>("users");
const clients = await store.all<{ id: string }>("clients");

console.log(
  `[seed] driver=${store.driver} users=${users.length} clients=${clients.length} demo=${DEMO_EMAIL} password=${DEMO_PASSWORD}`,
);
