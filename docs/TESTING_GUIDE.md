# Testing guide

## Automated suite (what CI runs)

```bash
npm run typecheck   # tsc --noEmit
npm test            # node:test via tsx — money, permissions, TOTP, automation, refresh, messaging, storage, time, custom fields, email transport, recurring
npm run build       # production build
```

The suite also covers webhook signing (`src/lib/signing.ts`): determinism, tamper
rejection, `v1=` prefix handling and the 300-second replay window.

`.github/workflows/ci.yml` runs those three steps on every push to `main` and on
`arena/**` branches, plus pull requests. The suite needs no database and no network:
it covers the pure layers (`src/lib/money.ts`, `src/lib/permissions.ts`,
`src/lib/totp.ts`, `src/lib/automation.ts`).

A permissions test caught a real bug: `permissionList()` used to emit
`clients.[object Object]`, so custom roles were saved with **zero** permissions.
It now emits `module.action` and is asserted against the module × action matrix.


## Automated gates in use

- `npm run build` — TypeScript + lint must pass before any deploy.
- Local smoke script: sign in, then `curl` each route for a 200
  (`/`, `/clients`, `/leads`, `/deals`, `/quotations`, `/projects`, `/tasks`,
  `/invoices`, `/payments`, `/expenses`, `/support`, `/products`, `/reports`,
  `/team`, `/roles`, `/audit-logs`, `/search?q=…`).
- RBAC matrix check: mint a session for each seeded role and assert
  `200` vs `307 → /?denied=1`.
- PDF: `GET /api/pdf/invoice/<id>` must start with `%PDF` and return
  `content-type: application/pdf`.
- Excel: `GET /api/export/invoices?format=xlsx` must start with `PK` (a real
  workbook) and carry `...spreadsheetml.sheet`.
- Attachments: upload through `/documents`, then `GET /api/files/<id>` returns the
  bytes with the original MIME type; a role without the parent module's `*.read`
  gets 403.
- Automation: create a high-priority ticket — the seeded "Escalate high-priority
  tickets" rule writes a notification and a row in the run log. A rule with an
  amount condition below the invoice total must not fire.
- REST API: `npm run api:dev` then `curl /api/v1/health` (public, returns driver and
  counts), `curl /api/v1/clients` (401 without a token), and a role without
  `invoices.read` must get 403.
- Playwright: `cd e2e && npx playwright install --with-deps chromium && npm test`
- Time tracking: `node --import tsx --test tests/time.test.ts` — elapsed seconds,
  h/m labels, billable rounding in minor units, manual input validation, UTC week
  boundaries, per-project totals (6 tests)
- Custom fields: `node --import tsx --test tests/custom-fields.test.ts` — key
  normalisation, definition validation (entity/type/dropdown options), option parsing,
  number/date/email/url coercion, required + checkbox rules, form namespacing, merging
  (unknown keys dropped), display formatting and sorting (11 tests)
- Custom field round-trip: run `npx tsx scripts/seed.mts`, then open `/custom-fields`
  (the four demo fields are seeded), add a field, save it on a client and confirm the
  value on the client page; deleting the field must keep `client.custom` on the record
- Email transport: `node --import tsx --test tests/email-transport.test.ts` — provider
  precedence (Resend over Gmail), App-Password whitespace stripping, SMTP defaults and
  overrides, Gmail success + `535` failure captured as text, Resend request shape and
  HTTP errors, and that the status probe never leaks the password (6 tests)
- Gmail auth in production: `curl "$APP_URL/api/health?probe=email&token=$HEALTH_PROBE_TOKEN"`
  (no mail is sent; `401` means the token is wrong, `ok:false` carries Google's error)
- Store read cache: `node --import tsx --test tests/store-cache.test.ts` — a repeated
  collection read is served locally, concurrent identical reads share one round trip,
  a `put`/`remove` is visible on the very next read, mutating a returned row cannot
  poison the cache, `list()` is cached per user, and `STORE_CACHE_MS=0` disables it
  (7 tests)
- Page speed in production: `curl -s "$APP_URL/api/health?probe=store&token=$HEALTH_PROBE_TOKEN"`
  → `timings` is the uncached cost per collection, `repeatTimings` the cached one
  (should be ~0 ms), and `cache.hits` proves the second pass came from memory
- Navigation feel: in the browser, a sidebar click must paint the skeleton
  immediately (`loading.tsx`) and then fill in; going back to a page visited less
  than 30 s ago must not re-render it (client router cache)
- Recurring invoices: `node --import tsx --test tests/recurring.test.ts` — interval
  validation, month-end anchoring (31 Jan → 28 Feb → 31 Mar), leap-day yearly,
  due-date clamping, due detection, 12-per-run catch-up cap, occurrence limits,
  input validation and the invoice draft (10 tests)
- Recurring round-trip: create a schedule starting today, run
  `runRecurringSchedules()`, then check the invoice's `issueDate`/`dueDate`/tax, that
  `nextRunDate` moved, and that a second run the same day creates **nothing**
- Cron endpoint: `curl -s "$APP_URL/api/cron/recurring?token=$CRON_SECRET"` must return
  `ok:true` with a summary; without the token it must be 401
- Storage: `node --import tsx --test tests/storage.test.ts` — driver selection,
  `CLOUDINARY_URL` parsing, signature vector, signed request shape (stubbed fetch),
  and the failure path (7 tests)
- Campaigns/channels: `node --import tsx --test tests/messaging.test.ts` — phone
  normalisation, merge fields, channel credential detection, audience audiences
- Refresh rotation: `node --import tsx --test tests/refresh.test.ts` — hashing at rest,
  rotation, replay revocation, expiry, logout and revoke-all (6 tests, isolated SQLite file)
  (browsers cannot be downloaded in this workspace, so these specs are unverified
  locally and validated by the CI `e2e` job instead).
- Backup drill: `npx tsx scripts/backup.mts` then restore into a scratch database with
  `CLIENTDESK_DB_PATH=/tmp/x.db npx tsx scripts/restore.mts <file>` and compare counts.
- Webhook check: run a tiny local receiver, register it in `/integrations`, create an
  invoice — the log shows HTTP 200 and the receiver can recompute
  `v1=HMAC-SHA256(secret, timestamp + body)` and match it. Point a webhook at a dead
  port to confirm the failure is **logged**, not swallowed.
- Email check: with no `RESEND_API_KEY`, "Send test email" must leave a `queued` row in
  the outbox with the reason attached; the rendered HTML contains the formatted amount.
- Import check: `POST /api/import` with two rows where one is a duplicate →
  redirect reports `created=1&skipped=1`; a role without `clients.write` gets
  `error=permission`.
- Business-logic check via `npx tsx` against the local store: lead conversion is
  idempotent, partial payments move an invoice to `paid` only at zero balance,
  refunds re-open it.

## Not yet automated

Jest unit tests, Supertest API tests and Playwright E2E. The NestJS API those
tests target is a later phase; the current server actions are covered by the
smoke + RBAC scripts above.
