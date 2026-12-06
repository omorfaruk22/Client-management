# ClientDesk — Client Management System

A calm, full-stack CRM workspace for **clients, leads, deals, projects, tasks and invoices**,
with role-based access control.
Built with Next.js 15 (App Router), React 19, Tailwind CSS v4, MongoDB Atlas and a
local SQLite fallback for development.

> **ডেমো:** `demo@clientdesk.app` / `demo1234` — লগইন পেজে আগেই বসানো থাকে।
> নিচে বাংলায় শুরু করার ধাপগুলো আছে।

---

## Live deployment

| | |
| --- | --- |
| **App** | https://client-management-six-gamma.vercel.app |
| **Sign in** | `demo@clientdesk.app` / `demo1234` |
| **Health probe** | https://client-management-six-gamma.vercel.app/api/health |
| **Vercel project** | `client-management` (team `omorfaruk22571-1586`) |
| **Database** | MongoDB Atlas → database `client_management` |

`/api/health` reports which storage driver is live (`mongodb` when Atlas is
reachable, `sqlite` otherwise) plus the last connection error, if any.

> The auto-generated production alias `client-management-omorfaruk22571-1586.vercel.app`
> is behind **Vercel Deployment Protection** (you must be signed in to Vercel).
> Use the short alias above for a public link, or turn protection off in
> Project → Settings → Deployment Protection.

---

## What's inside

| Module       | What you can do                                                                 |
| ------------ | ------------------------------------------------------------------------------- |
| **Auth**     | Register, sign in, sign out. Session cookies (HttpOnly, signed JWT), bcrypt hash |
| **Roles**    | 7 built-in roles + custom roles, module × action permission matrix, enforced in pages **and** server actions |
| **Team**     | Add teammates, assign roles, activate/deactivate accounts, last sign-in |
| **Leads**    | Funnel with status tabs, owner, source, follow-up dates, one-click conversion to client + deal (idempotent) |
| **Deals**    | Kanban pipeline, weighted forecast, win rate, stage moves, closed-deal history |
| **Quotations**| Proposals with line items, validity, status flow and one-click conversion to an invoice |
| **Payments** | Partial payments, refunds, method/reference, per-invoice balance, auto-settled invoices |
| **Expenses** | Claims with categories, approval workflow (pending → approved/rejected), spend reporting |
| **Support** | Tickets with SLA clocks (4h/24h/72h), priority, assignee, breach detection |
| **Products** | Price catalogue used by quotations so nobody invents numbers |
| **Reports** | Six-month invoiced/collected/spend chart, expense split, totals, CSV exports |
| **Communications** | Logged calls, emails, meetings and WhatsApp notes, with a per-client timeline |
| **Calendar** | Follow-ups, project deadlines, invoice due dates and ticket SLAs, grouped by day |
| **Knowledge base** | Internal articles with categories, drafts and view counts |
| **Import** | CSV import for clients or leads with column mapping, duplicate skipping and an audit entry |
| **Documents** | File attachments (up to 4 MB) attached to a client, invoice, expense or ticket, served through a permission-checked route |
| **Automation** | If-this-then-that rules that notify, assign or re-prioritise when invoices, tickets, leads or quotations change |
| **Notifications** | In-app notification centre fed by automation rules, payments and overdue invoices |
| **Webhooks** | Signed outbound events (`invoice.created`, `payment.received`, `invoice.paid`, …) with a delivery log and retry |
| **Email outbox** | Branded invoice/receipt/reminder/reset mail through Resend, or queued and inspectable when no key is set |
| **2FA** | TOTP two-factor sign-in with single-use recovery codes, plus in-app password change |
| **PDF & Excel** | Server-generated invoice/quotation PDFs (pdf-lib) and real .xlsx exports (exceljs) alongside CSV |
| **Search** | One box across clients, leads, deals, quotations, invoices, projects and tickets |
| **Audit log**| Append-only record of creates, updates, deletes, status/stage moves, sign-ins and role changes |
| **Dashboard**| KPIs, 6-month revenue chart, tasks due, unpaid invoices, activity feed, at-risk projects |
| **Clients**  | Directory with search + status tabs, contact details, tags, profile notes, internal notes |
| **Projects** | Budget, deadline, status, progress bar, per-project tasks and invoices          |
| **Tasks**    | Kanban-style board (To do / In progress / Done), priorities, due dates, quick add |
| **Invoices** | Line items, live totals, tax/VAT, draft → sent → paid flow, printable invoice view |
| **Settings** | Profile, company, currency (BDT/USD/EUR/GBP/INR), password change                 |

Every mutation is written through a single repository layer, and an activity log
records what happened so the dashboard always tells a story.

### Routes

```
/                     Dashboard (protected)
/clients              Client list      /clients/new   /clients/[id]   /clients/[id]/edit
/projects             Project board    /projects/new  /projects/[id]  /projects/[id]/edit
/tasks                Task board
/invoices             Invoice list     /invoices/new  /invoices/[id]  /invoices/[id]/edit
/leads                Lead funnel      /leads/new     /leads/[id]
/deals                Deal pipeline    /deals/new     /deals/[id]/edit
/quotations           Proposal list    /quotations/new /quotations/[id]
/payments             Receipts & refunds
/expenses             Claims + approvals
/support              Ticket queue     /support/new   /support/[id]
/products             Price catalogue
/reports              Analytics + CSV exports
/communications       Interaction log
/calendar             Deadlines, follow-ups, SLAs
/knowledge            Knowledge base     /knowledge/[slug]
/import               CSV import with column mapping
/documents            File attachments
/automation           Automation rules + run log
/notifications        In-app notifications
/integrations         Webhooks, delivery log, email outbox
/forgot-password      Password reset request
/login/reset/[token]  Set a new password
/search               Global search
/team                 Team & roles
/roles                Permission matrix (custom roles)
/audit-logs           Audit trail
/settings             Profile & security
/login  /register  /logout
```

---

## Roles & permissions

Sign in as `demo@clientdesk.app` for Super Admin. The other seeded accounts share the
same password (`demo1234`) and demonstrate the permission boundaries:

| Account | Role | Can reach |
| --- | --- | --- |
| `demo@clientdesk.app` | Super Admin | everything |
| `sales@clientdesk.app` | Sales Manager | clients, leads, deals, invoices (read), team list, audit, settings-free |
| `agent@clientdesk.app` | Sales Executive | clients, leads, deals, tasks — **no** invoices, team, roles, audit |
| `finance@clientdesk.app` | Finance Manager | invoices (full), clients/deals/projects (read), audit |
| `pm@clientdesk.app` | Project Manager | projects & tasks (full), clients/deals (read) |

Permissions are `module.action` strings (`clients.read`, `invoices.manage`, `roles.write`, …)
plus the `*` wildcard. They are checked in three places:

1. `requirePermission()` on every protected page,
2. `requirePermission()` inside **every** server action (so a hand-crafted POST cannot bypass the UI),
3. sidebar navigation filtering, so people only see what they can use.

Access is single-organisation: every teammate shares one dataset (clients, leads, deals,
projects, invoices) and each record keeps `createdBy` / `ownerId` for accountability.
Deactivated users are rejected by the session check.

### Known scope notes

- The dashboard aggregates organisation-wide KPIs for any signed-in user.
- Audit entries are capped at the 300 most recent rows in the UI (append-only in storage).
- Deleting a record is permanent unless the role has `*.manage`; soft delete/restore is on the roadmap.

---

## Quick start (local)

```bash
npm install
cp .env.example .env      # optional — sensible defaults are already in .env
npm run dev               # http://localhost:3000
```

Open <http://localhost:3000>, sign in with the prefilled demo account and the app
seeds a complete sample workspace on first run — roles, 5 teammates, 6 clients,
5 projects, 10 tasks, 6 invoices, 7 leads, 6 deals, notes and activity.

### বাংলায় শুরু করো

1. `npm install`
2. `npm run dev`
3. ব্রাউজারে `http://localhost:3000` খোলো → ডেমো ইমেইল/পাসওয়ার্ড আগেই বসানো, শুধু **Sign in** চাপো।

---

## How data is stored

The app talks to a small document-store interface (`src/lib/store`) with two drivers:

| Environment                       | Driver              | Notes                                             |
| --------------------------------- | ------------------- | ------------------------------------------------- |
| `MONGODB_URI` set and reachable   | MongoDB Atlas       | Recommended for Vercel / production               |
| `MONGODB_URI` missing/unreachable | SQLite (`data/app.db`) | Zero-config local dev, file based               |

On startup the Mongo driver runs a health check. If Atlas is unreachable (for
example, this sandbox blocks outbound port 27017), it logs a warning and falls back
to SQLite automatically — so the app always runs, and the same business logic is
used by both drivers.

### Environment variables

```bash
DATABASE_FILE=./data/app.db   # SQLite path (fallback store)
AUTH_SECRET=<random hex>      # signs session cookies — generate with: openssl rand -hex 32
MONGODB_URI=mongodb+srv://…   # enables Atlas
MONGODB_DB=client_management  # optional database name
```

---

## Deploy to Vercel

1. Push this repo to GitHub and import it in Vercel.
2. **Settings → Environment Variables**, add:
   - `MONGODB_URI` = your Atlas connection string
   - `AUTH_SECRET` = a fresh random secret
3. In **MongoDB Atlas → Network Access**, allow `0.0.0.0/0` (or Vercel's IPs) so
   the serverless functions can connect.
4. **Match the region to the database.** `vercel.json` sets
   `"regions": ["bom1"]`; change it to the Vercel region closest to your Atlas
   cluster (Atlas shows the cluster's cloud/region on its overview page, e.g.
   AWS `ap-south-1` → `bom1`, `us-east-1` → `iad1`). A mismatch is the usual
   reason the app feels slow: every query pays the round trip. Verify with
   `curl -s "$APP_URL/api/health?probe=store&token=$HEALTH_PROBE_TOKEN"` — a
   healthy setup answers each collection in single-digit milliseconds.
5. Deploy. The first request creates the demo workspace automatically.

> SQLite is not used on Vercel (the filesystem is ephemeral), so `MONGODB_URI`
> is required there for data to persist.

---

## Project structure

```
src/
  app/
    (auth)/login, register        public auth screens
    (app)/                        authenticated shell (sidebar + pages)
    actions/                      server actions: clients, projects, tasks, invoices, settings, auth
    logout/route.ts               clears the session cookie
  components/                     AppShell, forms, invoice editor, UI primitives
  lib/
    repo.ts                       all business logic (shared by both drivers)
    store/{types,sqlite,mongo,index}.ts
    auth.ts                       JWT session + password hashing
    seed.ts                       first-run demo workspace
    types.ts, utils.ts            types, money/date formatting, status colours
```

### Design notes

- **Money is stored in integer cents** to avoid floating point drift.
- **Invoice status is derived**: a `sent` invoice past its due date reads as `overdue`.
- Server actions + `revalidatePath` keep every page fresh without client-side fetch code.
- All queries are scoped by `userId`, so one workspace never sees another's data.

### Page speed

Navigation used to feel slow because every page is dynamic (it needs the session
cookie) and the repository layer reads whole collections: one collection read
against the hosted cluster costs ~190 ms, and a single dashboard render asked
for the same collection several times. What changed:

- **The function region** — the single biggest cost: `vercel.json` pins the
  functions to `bom1`, the region next to the Atlas cluster and the user. One
  collection read measured **187 ms** from the default `iad1` and **1–4 ms** from
  `bom1`; the six collections a dashboard touches went from **1125 ms** to
  **13 ms**. If you move the cluster, move this too (see *Deploy to Vercel*).
- **A loading boundary** — `src/app/(app)/loading.tsx` paints a skeleton the
  moment a link is clicked, instead of leaving the old screen until the server
  render finishes.
- **A short read cache** — `src/lib/store/cache.ts` keeps collection reads for
  `STORE_CACHE_MS` (default 10 s), de-duplicates concurrent identical reads, and
  drops the entry on every `put`/`remove`. Duplicate scans inside one render
  collapse into one round trip; server actions still `revalidatePath`, so a
  mutation is always visible immediately.
- **Indexes** — `userId` on every tenant collection, plus `invoiceId`,
  `clientId`, `projectId` and the notification sort keys, created once per
  process.
- **Scoped notification reads** — the unread badge uses `{ userId }` instead of
  scanning the collection on every authenticated render.
- **No prefetch storm** — the ~25 dynamic sidebar links render their skeleton on
  click rather than each prefetching a route boundary on every page load.
- **Client router cache** — `experimental.staleTimes` keeps a visited page for
  30 s, so back/forward is instant.

Measure it (token-guarded, safe to call in production):

```bash
curl -s "$APP_URL/api/health?probe=store&token=$HEALTH_PROBE_TOKEN" | jq
# {timings, totalMs, repeatTimings, repeatTotalMs, cache:{hits,misses,...}, driver}
```

---

## Scripts

```bash
npm run dev     # dev server on 0.0.0.0:3000
npm run build   # production build
npm start       # run the production build
```

---

## Security notes

- The MongoDB password shared in chat should be **rotated** in Atlas
  (Database Access → edit user → Edit Password), then updated in your env vars.
- Generate a strong `AUTH_SECRET` before deploying; the local default is for
  development only.
- Passwords are hashed with bcrypt (10 rounds) and sessions use signed,
  HttpOnly cookies with a 30-day expiry.
- A rotating refresh token (`cms_refresh`, hash-at-rest) sits beside the session.
  Every refresh issues a new token; replaying an old one revokes the whole family,
  and `GET /logout` kills it. The settings page lists live devices and can sign
  every other device out.

---

## Build phases

The full enterprise specification is being delivered in phases; this table is the
honest status of what is live in this build.

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Auth, session security, roles, permissions, team management, leads, deal pipeline, audit log | **Shipped** |
| 2 | Client 360°: contacts, notes, projects, invoices, tickets per client; products catalogue | **Shipped** |
| 3 | Quotations with print/PDF view + convert to invoice; partial payments, refunds, invoice balances; expenses with approvals | **Shipped** |
| 4 | Support tickets with SLA tracking, knowledge base, communications log, calendar | **Shipped** |
| 5 | Automation rules (notify / assign / re-prioritise), in-app notifications, document attachments, PDF + Excel export | **Shipped (in-app, no queue needed)** |
| 5b | Outbound email/SMS/WhatsApp delivery, webhooks, campaigns, real-time sockets | **Channels + campaigns shipped (delivery needs credentials)** |
| 6 | Reports, CSV exports, global search, CSV import with column mapping | **Shipped** |
| 7 | 2FA sign-in, recovery codes, unit-test suite, CI workflow, Dockerfile + compose | **Shipped (unit + CI)** |
| 8 | Signed webhooks, email outbox + Resend transport, password reset, integrations UI | **Shipped** |
| 9 | NestJS REST API v1, logical backup/restore drill (verified), Playwright E2E specs + CI job | **Shipped (CI green; browsers unavailable locally)** |
| 10 | Refresh-token rotation with reuse detection, `/auth/login`, `/auth/refresh`, `/auth/logout`, active-session list + "sign out everywhere" | **Shipped (unit + live API smoke)** |
| 11 | Campaigns across email/SMS/WhatsApp: queue-then-deliver, per-recipient delivery log, retry, `{{first_name}}` merge fields, hosted-channel status | **Shipped (queue verified; live delivery needs provider keys)** |
| 12 | Live notifications over Server-Sent Events; Cloudinary attachment storage with database fallback | **Shipped (SSE verified live; Cloudinary path unit-tested, needs keys)** |
| 13 | Time tracking: one running timer per person, manual entries, weekly totals per project, exact billable amounts in minor units | **Shipped (store round-trip + unit tests; E2E in CI)** |
| 14 | Custom fields: tenant-defined fields on clients, projects and invoices — 8 types, per-type validation, required rules, dropdowns, rendered on every form + detail page, exposed over REST | **Shipped (unit tests + live render + store round-trip)** |
| 15 | Gmail / Google Workspace SMTP transport for the outbox and campaigns, with an App-Password auth probe | **Shipped (unit tests; live SMTP auth needs a 16-character App Password)** |
| 16 | Recurring invoices (weekly/monthly/quarterly/yearly, month-end anchored), invoice/reminder/receipt emails, daily Vercel Cron job with a secret | **Shipped (unit tests + store round-trip; cron verified live)** |
| 17 | Speed: functions pinned to `bom1` next to Atlas, route-level loading boundary, 10 s read cache with write invalidation, Mongo indexes, scoped notification reads, no prefetch storm | **Shipped (7 unit tests + measured with `?probe=store`: 187 ms → 1–4 ms per collection across regions, 0 ms from cache)** |

Money is stored in integer minor units everywhere; financial mutations are single-document
transactions so partial states cannot be persisted.

---

## Optional environment variables

| Variable | Effect |
| --- | --- |
| `RESEND_API_KEY` | Delivers outbox + campaign email through Resend (preferred when set). Without any provider mail stays queued (visible at `/integrations`). |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD` | Fallback transport: send through Gmail / Google Workspace SMTP (`smtp.gmail.com:465`). The password must be a 16-character **App Password** — Google rejects the normal account password over SMTP. |
| `GMAIL_SMTP_HOST`, `GMAIL_SMTP_PORT`, `GMAIL_SMTP_SECURE` | Optional SMTP overrides (default `smtp.gmail.com`, `465`, TLS). |
| `EMAIL_FROM` | From-address, e.g. `ClientDesk <billing@yourdomain.com>`. Defaults to the Gmail account, then Resend's demo sender. |
| `CRON_SECRET` | Required by `GET /api/cron/recurring` — Vercel Cron sends it as `Authorization: Bearer …`; the same endpoint accepts `?token=`. |
| `HEALTH_PROBE_TOKEN` | Enables the token-guarded ops probes: `GET /api/health?probe=email&token=…` runs an SMTP AUTH check against Gmail without sending mail, and `?probe=store` reports per-collection store timings plus cache counters. |
| `STORE_CACHE_MS` | How long the store read cache keeps a collection (default `10000`; `0` disables it). Every write drops the entry immediately. |
| `APP_URL` | Absolute base URL used inside email links. |
| `SMS_GATEWAY_URL`, `SMS_GATEWAY_TOKEN` | Generic JSON SMS gateway for the SMS channel; without them SMS stays `queued`. |
| `SMS_SENDER_ID` | Optional alphanumeric sender shown on SMS. |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` | Meta Cloud API credentials for the WhatsApp channel. |
| `CLOUDINARY_URL` or `CLOUDINARY_CLOUD_NAME` + `CLOUDINARY_API_KEY` + `CLOUDINARY_API_SECRET` | Store attachments on Cloudinary instead of base64 in MongoDB; raises the per-file limit from 4 MB to 20 MB. |

---

## Repository layout

| Path | What it is |
| --- | --- |
| `src/` | Next.js App Router app — UI, server actions, API routes |
| `apps/api/` | NestJS REST API v1 over the **same** store + business logic (separate service, not part of the Vercel deploy) |
| `e2e/` | Playwright specs + config (run in CI) |
| `scripts/` | `backup.mts` / `restore.mts` logical backup drill, `seed.mts` workspace seeder |
| `docs/` | Architecture, schema, RBAC, API, auth, testing, deployment, backup, integrations |

## REST API v1

```bash
npm run api:dev        # http://0.0.0.0:3101/api/v1
npm run api:typecheck
npm run seed           # roles + demo workspace, idempotent (no browser needed)
```

`POST /api/v1/auth/login` → `{ accessToken, refreshToken }`; `POST /api/v1/auth/refresh`
rotates and `POST /api/v1/auth/logout` revokes the family. See
`docs/API_DOCUMENTATION.md` for the failure codes.

`/api/v1/health` is public; everything else takes the same `AUTH_SECRET` session JWT
(`Authorization: Bearer …` or the `cms_session` cookie) and the same permission checks.
Money-moving writes deliberately stay in the Next.js actions so there is one write path.
See `apps/api/README.md`.

---

## Tests and CI

```bash
npm run typecheck   # tsc --noEmit
npm test            # node:test via tsx — money maths, RBAC catalogue, TOTP, automation conditions
npm run build
```

`.github/workflows/ci.yml` runs all three on every push (`main`, `arena/**`) and on pull
requests. `Dockerfile` + `docker-compose.yml` give a local production-parity stack
(app + MongoDB); the compose stack has not been built inside this workspace, so treat
the image as untested rather than proven.

---

## Documentation

| Document | Contents |
| --- | --- |
| [`docs/PROJECT_ARCHITECTURE.md`](docs/PROJECT_ARCHITECTURE.md) | Layers, data flow, rules the code follows |
| [`docs/DATABASE_SCHEMA.md`](docs/DATABASE_SCHEMA.md) | Every collection, key fields and the money invariants |
| [`docs/AUTHENTICATION.md`](docs/AUTHENTICATION.md) | Sessions, hashing, what is not implemented yet |
| [`docs/RBAC_DOCUMENTATION.md`](docs/RBAC_DOCUMENTATION.md) | Permission catalogue, built-in roles, enforcement points |
| [`docs/API_DOCUMENTATION.md`](docs/API_DOCUMENTATION.md) | HTTP endpoints, CSV exports, server-action inventory |
| [`docs/DEPLOYMENT_GUIDE.md`](docs/DEPLOYMENT_GUIDE.md) | Vercel + Atlas deployment and health verification |
| [`docs/ENVIRONMENT_SETUP.md`](docs/ENVIRONMENT_SETUP.md) | Environment variables and local setup |
| [`docs/BACKUP_AND_RESTORE.md`](docs/BACKUP_AND_RESTORE.md) | mongodump/mongorestore and a restore drill |
| [`docs/TESTING_GUIDE.md`](docs/TESTING_GUIDE.md) | Gates that run today, and what is not yet automated |
| [`docs/INTEGRATION_GUIDE.md`](docs/INTEGRATION_GUIDE.md) | Seams for email, uploads, gateways, automations |
