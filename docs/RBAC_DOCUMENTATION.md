# RBAC

Permissions are strings: `<module>.<action>` where action ∈ `read | write | manage`.
`*` grants everything; `<module>.*` grants a whole module.

Modules: clients, leads, deals, quotations, projects, tasks, invoices, payments,
expenses, support, projects, time, tasks, products, communications, campaigns, kb, documents, automation,
integrations, reports, users, roles, audit, settings, custom.

`custom` gates the tenant-defined custom-field **definitions** (`/custom-fields`):
`custom.read` for everyone (so roles can see the fields), `custom.write` to add or
rename, `custom.manage` to delete. The *answers* need no extra permission — they are
part of the client/project/invoice record, so `clients.write`, `projects.write` and
`invoices.write` already cover them.

Notifications are personal and need no permission: every signed-in user reads
their own feed at `/notifications`.

## Built-in roles (app-managed, read-only in the UI)

| Role | Access |
| --- | --- |
| Super Admin | `*` — everything, including roles and settings |
| Admin | every operational module + documents, automation, integrations, reports, users, settings, custom fields, audit read |
| Sales Manager | clients, leads, deals, quotations, products read, payments read, support, communications, kb, documents, automation read, integrations read, reports, users read |
| Sales Executive | clients, leads, deals, quotations, tasks, projects read, products read, support, communications, kb, documents |
| Finance Manager | invoices, payments, expenses (full), quotations read, clients/deals/projects read, documents, automation read, integrations read, reports, audit |
| Project Manager | projects, tasks (full), clients/deals/quotations/support read, communications, kb, documents, reports |
| Employee | tasks, projects read, clients read, support read, kb read, communications read, documents read |

Custom roles can be created with any combination of the matrix.

## Enforcement points

1. Page render: `requirePermission()` in every `page.tsx`.
2. Mutation: `requirePermission()` inside every server action.
3. Navigation: sidebar filters items by permission.
4. API: `/api/export/[type]`, `/api/pdf/*` and `/api/files/[id]` check the session and
   the matching `*.read` permission (403 otherwise). An attachment inherits the
   permission of the record it hangs off — invoice files need `invoices.read`.

## Changing access

Edit a custom role under `/roles`; system roles are refreshed from
`src/lib/permissions.ts` on each seed so new modules never silently disappear
from an existing role.
