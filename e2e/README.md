# End-to-end tests (Playwright)

```bash
npm install
npx playwright install --with-deps chromium
npm test                     # starts `npm run dev` automatically unless E2E_NO_SERVER=1
```

- `tests/auth.spec.ts` — redirect for anonymous users, generic credential error, demo sign-in, notification centre, reset form.
- `tests/crm.spec.ts` — create a client, invoice list, real PDF download, knowledge base, integrations surface.
- `tests/api.spec.ts` — REST API health + 401s; skipped unless `API_BASE_URL` is set.

Environment: `E2E_BASE_URL`, `E2E_EMAIL`, `E2E_PASSWORD`, `API_BASE_URL`, `E2E_NO_SERVER`.

**Status:** these specs have **not** been executed in this workspace — the Chromium
download is blocked here (`Failed to download Chrome for Testing`). They are wired into
CI, where browsers are available, so treat them as unverified until that job is green.
