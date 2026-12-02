# RBAC

Permissions are strings: `<module>.<action>` where action ∈ `read | write | manage`.
`*` grants everything; `<module>.*` grants a whole module.

Modules: clients, leads, deals, quotations, projects, tasks, invoices, payments,
expenses, support, products, reports, users, roles, audit, settings.

## Built-in roles (app-managed, read-only in the UI)

| Role | Access |
| --- | --- |
| Super Admin | `*` — everything, including roles and settings |
| Admin | every operational module + reports, users, settings, audit read |
| Sales Manager | clients, leads, deals, quotations, products read, payments read, support, reports, users read |
| Sales Executive | clients, leads, deals, quotations, tasks, projects read, products read, support |
| Finance Manager | invoices, payments, expenses (full), quotations read, clients/deals/projects read, reports, audit |
| Project Manager | projects, tasks (full), clients/deals/quotations/support read, reports |
| Employee | tasks, projects read, clients read, support read |

Custom roles can be created with any combination of the matrix.

## Enforcement points

1. Page render: `requirePermission()` in every `page.tsx`.
2. Mutation: `requirePermission()` inside every server action.
3. Navigation: sidebar filters items by permission.
4. API: `/api/export/[type]` checks the session and the matching `*.read` permission (403 otherwise).

## Changing access

Edit a custom role under `/roles`; system roles are refreshed from
`src/lib/permissions.ts` on each seed so new modules never silently disappear
from an existing role.
