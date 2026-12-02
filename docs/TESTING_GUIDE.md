# Testing guide

## Automated gates in use

- `npm run build` — TypeScript + lint must pass before any deploy.
- Local smoke script: sign in, then `curl` each route for a 200
  (`/`, `/clients`, `/leads`, `/deals`, `/quotations`, `/projects`, `/tasks`,
  `/invoices`, `/payments`, `/expenses`, `/support`, `/products`, `/reports`,
  `/team`, `/roles`, `/audit-logs`, `/search?q=…`).
- RBAC matrix check: mint a session for each seeded role and assert
  `200` vs `307 → /?denied=1`.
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
