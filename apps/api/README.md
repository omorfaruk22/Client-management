# ClientDesk REST API v1 (NestJS)

A separate NestJS service that exposes the same business logic as the web app —
it imports `src/lib/repo.ts` and `src/lib/store` directly, so there is **one** data
layer, one set of invariants and no duplicated queries.

```bash
cd apps/api
npm install
AUTH_SECRET=… npm run dev        # http://localhost:3101/api/v1
```

## Auth

Every endpoint except `/health` requires a session JWT — either
`Authorization: Bearer <token>` or the `cms_session` cookie. Tokens are the same
HS256 tokens the web app issues (signed with `AUTH_SECRET`), and permissions are
checked with the same `can()` helper. Missing token → 401, wrong permission → 403.

## Auth endpoints (refresh-token rotation)

| Method | Path | Permission |
| --- | --- | --- |
| POST | `/auth/login` | public — `{email,password}` → `{accessToken, refreshToken, expiresIn, user}` |
| POST | `/auth/refresh` | public — `{refreshToken}` (or the `cms_refresh` cookie) → a new pair |
| POST | `/auth/logout` | public — revokes the whole token family behind the token |

Tokens are 32 random bytes stored only as a SHA-256 hash in `refreshTokens`. Each
sign-in starts a *family*; refreshing retires the presented token, and replaying a
retired token revokes every token in the family (401 `{"code":"reused"}`).
Accounts with 2FA must complete TOTP in the web app — `/auth/login` rejects them.

## Endpoints

| Method | Path | Permission |
| --- | --- | --- |
| GET | `/health` | public |
| GET | `/clients?search=&status=` | `clients.read` |
| GET | `/clients/:id` | `clients.read` |
| GET | `/clients/:id/interactions` | `communications.read` |
| POST | `/clients/:id/interactions` | `communications.write` |
| GET | `/invoices?status=&clientId=` | `invoices.read` |
| GET | `/invoices/:id` | `invoices.read` |
| GET | `/payments` | `payments.read` |
| GET | `/expenses?status=` | `expenses.read` |
| GET | `/products` | `products.read` |
| GET | `/reports` | `reports.read` |
| GET | `/leads` | `leads.read` |
| GET | `/deals` | `deals.read` |
| GET | `/projects` | `projects.read` |
| GET | `/tasks` | `tasks.read` |
| GET | `/tickets?status=` | `support.read` |
| GET | `/time-entries?projectId=` | `time.read` |
| GET | `/custom-fields?entity=` | `custom.read` |
| GET | `/campaigns`, `/messages?channel=` | `campaigns.read` |
| GET | `/automation/runs` | `automation.read` |

## Scope

Read-oriented by design: the financial write path (payments, refunds, invoice
status) stays in the Next.js server actions so there is exactly one place where money
can move. The single write endpoint here is logging a communication, which is
append-only and permission-checked.
