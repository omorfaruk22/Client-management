# ClientDesk — Client Management System

A calm, full-stack workspace for managing **clients, projects, tasks and invoices**.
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
/settings             Profile & security
/login  /register  /logout
```

---

## Quick start (local)

```bash
npm install
cp .env.example .env      # optional — sensible defaults are already in .env
npm run dev               # http://localhost:3000
```

Open <http://localhost:3000>, sign in with the prefilled demo account and the app
seeds a complete sample workspace on first run (6 clients, 5 projects, 10 tasks,
6 invoices, notes and activity).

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
4. Deploy. The first request creates the demo workspace automatically.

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
