# API documentation

The application is server-rendered; mutations are Next.js **server actions**
(POST to the page, CSRF-protected by the framework, permission-checked).

## HTTP endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/health` | public | Storage driver, Mongo error (redacted), user count |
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
