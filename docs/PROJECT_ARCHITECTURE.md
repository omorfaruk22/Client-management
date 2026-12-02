# Project architecture

ClientDesk is a single-organisation CRM. It is a **modular monolith** built on
Next.js (App Router, React Server Components) with a document-store data layer
that runs on MongoDB Atlas in production and SQLite locally.

```
Browser ──► Next.js (server components + server actions)
                │
                ├─ src/lib/auth.ts        session cookie (JWT, HttpOnly)
                ├─ src/lib/permissions.ts permission catalogue + built-in roles
                ├─ src/lib/repo.ts        all business logic (single source of truth)
                └─ src/lib/store/*        DocStore: mongodb | sqlite
```

## Layers

| Layer | Files | Responsibility |
| --- | --- | --- |
| Presentation | `src/app/(app)/**`, `src/app/(auth)/**` | Pages, layouts, printable documents |
| Interaction | `src/app/actions/*.ts` | Server actions: validate input, check permission, call repo, audit, revalidate |
| Domain | `src/lib/repo.ts` | Read/write logic, money maths, status transitions, reporting |
| Data | `src/lib/store/{mongo,sqlite}.ts` | `all/list/get/put/remove/nextSeq` over one collection per kind |
| Platform | `src/lib/auth.ts`, `src/lib/permissions.ts` | Sessions, RBAC |
| Contracts | `src/lib/types.ts`, `src/lib/store/types.ts` | TypeScript domain model |

## Rules the code follows

1. **Every mutation goes through a server action** that calls `requirePermission()`
   before touching data — the UI is never the security boundary.
2. **Money is integer minor units** (poisha/cents). No floats in storage.
3. **UTC ISO strings** for timestamps; `YYYY-MM-DD` for calendar dates.
4. **Derived values are derived** — invoice balance, quotation totals, SLA breach
   and pipeline value are computed from stored documents, never duplicated.
5. **Audit trail is append-only** — writes to `auditLogs` only.
6. **Org-wide data** — every signed-in teammate sees the same records; ownership
   (`userId`, `ownerId`) is kept for accountability, not isolation.

## Cross-cutting behaviour

- `revalidatePath("/", "layout")` after each mutation keeps every page fresh.
- The `DocStore` interface is the only place that knows about a database; swapping
  a backend is a single new file.
- `safeUser()` strips password hashes and normalises legacy documents on read.
