# API documentation

The application is server-rendered; mutations are Next.js **server actions**
(POST to the page, CSRF-protected by the framework, permission-checked).

## HTTP endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/health` | public | Storage driver, Mongo error (redacted), user count. Token-guarded probes: `?probe=email&token=…` (SMTP AUTH, sends nothing) and `?probe=store&token=…` (per-collection timings + read-cache counters) |
| GET | `/api/export/invoices` | `invoices.read` | CSV of invoices with totals, paid and balance |
| GET | `/api/export/payments` | `payments.read` | CSV of receipts and refunds |
| GET | `/api/export/expenses` | `expenses.read` | CSV of expense claims |
| GET | `/api/export/clients` | `clients.read` | CSV of clients with invoiced/outstanding |
| GET | `/api/export/leads` | `leads.read` | CSV of the lead funnel |
| GET | `/api/export/deals` | `deals.read` | CSV of the pipeline |
| GET | `/api/export/tickets` | `support.read` | CSV of tickets with SLA state |
| GET | `/api/pdf/invoice/{id}` | `invoices.read` | Server-rendered A4 invoice PDF (`pdf-lib`, no external service) |
| GET | `/api/pdf/quotation/{id}` | `quotations.read` | Server-rendered quotation PDF |
| GET | `/api/files/{id}` | permission of the parent record | Streams an attachment stored in the database |
| POST | `/api/import` | `clients.write` / `leads.write` | Bulk import from mapped CSV rows (form fields: `entity`, `rows` JSON). Redirects to `/import?created=…&skipped=…`; skips duplicates by email or name; max 500 rows |

Responses: `401` without a session, `403` without the permission, `404` unknown type.
CSV files are UTF-8 with a `text/csv` content type and a dated filename.

## Server actions (page-scoped)

| Module | Actions |
| --- | --- |
| auth | `loginAction`, `registerAction`, logout route |
| clients | create, update, status, delete, add note, delete note |
| projects / tasks | create, update, status/toggle, delete |
| invoices | create, update, status, delete |
| billing | product create/delete, record payment, delete payment, quotation create/status/convert/delete, expense create/status/delete |
| leads | create, update, status, convert, delete |
| deals | create, update, stage, delete |
| support | ticket create/update/delete, contact create/delete |
| team | invite, role, status, department, role CRUD |

Every action validates input, checks `requirePermission`, writes an audit entry and
revalidates the layout.

## NestJS REST API v1 (`apps/api`)

A second delivery channel over the same data layer, for integrations that would rather
call JSON than scrape pages. Base path `/api/v1`, default port 3101.

| Method | Path | Permission |
| --- | --- | --- |
| POST | `/auth/login` | public — email + password → access + refresh token |
| POST | `/auth/refresh` | public — rotates the refresh token (body or `cms_refresh` cookie) |
| POST | `/auth/logout` | public — revokes the whole refresh-token family |
| GET | `/health` | public |
| GET | `/clients?search=&status=` · `/clients/:id` | `clients.read` |
| GET/POST | `/clients/:id/interactions` | `communications.read` / `.write` |
| GET | `/invoices`, `/invoices/:id` | `invoices.read` |
| GET | `/payments`, `/expenses`, `/products`, `/reports` | matching `*.read` |
| GET | `/leads`, `/deals`, `/projects`, `/tasks`, `/tickets`, `/automation/runs` | matching `*.read` |
| GET | `/campaigns`, `/messages?channel=` | `campaigns.read` |
| GET | `/time-entries?projectId=` | `time.read` |
| GET | `/custom-fields?entity=client\|project\|invoice` | `custom.read` |

Auth is the same HS256 session token; `@Require("invoices.read")` decorators are enforced
by a global guard, so the 401/403 behaviour matches the web app exactly.

### Refresh-token rotation

`POST /auth/login` returns `{ accessToken, refreshToken, tokenType, expiresIn, user }`.
The refresh token is 32 random bytes, stored **only** as a SHA-256 hash in the
`refreshTokens` collection, and belongs to a *family* created for that sign-in.

```bash
# 1. sign in
curl -s -X POST $API/api/v1/auth/login -H 'content-type: application/json' \
  -d '{"email":"demo@clientdesk.app","password":"demo1234"}'
# 2. rotate — the old token can never be used again
curl -s -X POST $API/api/v1/auth/refresh -H 'content-type: application/json' \
  -d '{"refreshToken":"<token>"}'
# 3. replay the old token → 401 {"code":"reused"} and the family is revoked
# 4. POST /auth/logout {"refreshToken":"<token>"} → 200 {"ok":true}
```

| Situation | Status | Body |
| --- | --- | --- |
| unknown token | 401 | `{"code":"invalid"}` |
| past `expiresAt` | 401 | `{"code":"expired"}` |
| rotated token replayed | 401 | `{"code":"reused"}` — family revoked |
| token from a revoked/logged-out family | 401 | `{"code":"revoked"}` |

Rule of thumb: a 401 `reused` or `revoked` means the client must sign in again; do not
retry the refresh call. Accounts with 2FA enabled must complete the TOTP step in the web
app — `/auth/login` refuses them on purpose.
