# Database schema

One MongoDB collection per document kind (`src/lib/store/types.ts → KINDS`).
The domain `id` is stored as `_id` (string) and restored on read.

| Collection | Purpose | Key fields |
| --- | --- | --- |
| `users` | Accounts | `name, email, passwordHash, roleId, department, status, lastLoginAt` |
| `roles` | Permission sets | `key, name, permissions[]` (`module.action`, `*`), `isSystem` |
| `clients` | Client companies | `name, company, email, phone, website, address, status, tags, notes` |
| `contacts` | People at a client | `clientId, name, title, email, phone, isPrimary` |
| `leads` | Pre-sales enquiries | `name, company, source, service, valueCents, priority, status, ownerId, followUpDate, convertedClientId, convertedDealId` |
| `deals` | Opportunities | `name, clientId, leadId, valueCents, probability, stage, expectedCloseDate, ownerId, closedAt` |
| `quotations` | Proposals | `number QTN-YYYY-NNNN, clientId, title, items[], taxRate, status, validUntil, convertedInvoiceId` |
| `projects` | Delivery work | `clientId, name, status, budgetCents, startDate, dueDate` |
| `tasks` | Work items | `title, projectId, clientId, status, priority, dueDate` |
| `invoices` | Billing documents | `number INV-YYYY-NNNN, clientId, projectId, issueDate, dueDate, taxRate, status, items[], paidAt` |
| `payments` | Receipts & refunds | `invoiceId, clientId, amountCents, kind (payment\|refund), method, reference, paidAt` |
| `expenses` | Spending claims | `category, vendor, amountCents, spentAt, status (pending\|approved\|rejected), requestedBy, approvedBy` |
| `tickets` | Support issues | `clientId, subject, priority, status, channel, assigneeId, slaDueAt, firstResponseAt, resolvedAt` |
| `notes` | Internal notes | `clientId, body` |
| `activity` | Human-readable feed | `entityType, entityId, action, message` |
| `auditLogs` | Immutable audit trail | `userId, userName, module, action, recordId, message, createdAt` |
| `products` | Price catalogue | `name, sku, unit, unitPriceCents, taxRate, active` |
| `interactions` | Communications log | `clientId, type (call\|email\|meeting\|whatsapp\|note), subject, body, occurredAt, durationMinutes, ownerId` |
| `kbArticles` | Knowledge base | `title, slug, category, body, published, views` |
| `notifications` | In-app alerts | `userId, kind, title, body, href, readAt` |
| `automationRules` | Automation | `name, trigger, conditionField/Operator/Value, actionType/ActionValue, enabled, runCount, lastRunAt` |
| `automationRuns` | Automation history | `ruleId, ruleName, trigger, recordLabel, result` |
| `attachments` | Documents | `entityType (client\|invoice\|expense\|ticket), entityId, entityLabel, name, mimeType, size, data (base64)` |
| `emails` | Outbound mail + outbox | `to, subject, html, kind, status (queued\|sent\|failed), provider, error, entityType, entityId, sentAt` |
| `webhooks` | Registered endpoints | `url, secret, events[], enabled, lastStatus, lastAttemptAt` |
| `webhookDeliveries` | Delivery log | `webhookId, event, payload, statusCode, ok, attempt, error, durationMs` |
| `passwordResets` | One-time reset tokens | `userId, tokenHash (SHA-256), expiresAt, usedAt` |
| `counters` | Number sequences | `_id: invoice-2026 \| quotation-2026`, `seq` |

## Invariants

- `invoice.totalCents = Σ quantity × unitPriceCents + tax(taxRate%)`.
- `invoice.paidCents = Σ payments − Σ refunds` (computed, never stored on the invoice).
- `invoice.balanceCents = max(0, totalCents − paidCents)`; the invoice flips to
  `paid` exactly when the balance reaches zero, and back to `sent` if a refund re-opens it.
- `quotation.status = accepted` is set automatically when it is converted to an invoice;
  a quotation converts at most once (`convertedInvoiceId` guard).
- `ticket.slaDueAt = createdAt + SLA(priority)`: high 4h, medium 24h, low 72h.

## Campaigns and multi-channel messages

| Collection | Purpose |
| --- | --- |
| `campaigns` | One row per campaign: `channel` (email/sms/whatsapp), `audience` (clients/active-clients/leads), copy, status and counters (`recipientCount`, `queuedCount`, `sentCount`, `failedCount`). |
| `messages` | The delivery log: one row per recipient with `status` (`queued`→`sent`/`failed`), provider name, provider message id, error text and `sentAt`. |

Messages are written **before** the provider is called. If a channel has no
credentials the row simply stays `queued` — nothing is ever recorded as sent that
was not handed to a provider.

## Attachments

`attachments` rows carry `storage` (`database` or `cloudinary`), `url` and `publicId`
alongside the base64 `data`. Inline rows keep their bytes in `data`; Cloudinary rows
leave `data` empty and are served by redirecting `/api/files/<id>` (permission is still
checked first). Deleting a Cloudinary-backed attachment also issues the remote destroy
call, best-effort.

## Time tracking

| Collection | Purpose |
| --- | --- |
| `timeEntries` | One row per timed block: `ownerId`/`ownerName`, optional `clientId`, `projectId` and `taskId`, `description`, UTC `startedAt`/`endedAt`, `durationSeconds`, `billable`, `hourlyRateCents` and the frozen `amountCents`. |

`endedAt === null` means the timer is still running; starting a second timer closes
the first automatically. `amountCents = round(durationSeconds × hourlyRateCents / 3600)`
so values stay integer minor units and are frozen when the timer stops.

## Recurring invoices

| Collection | Purpose |
| --- | --- |
| `recurringInvoices` | A billing schedule: `clientId`, optional `projectId`, `name`, `interval` (`weekly` \| `monthly` \| `quarterly` \| `yearly`), `startDate`, `nextRunDate`, `dueInDays`, template `items[]`, `taxRate`, `notes`, `emailClient`, `status` (`active` \| `paused` \| `finished`), `occurrences`, optional `maxOccurrences`, `lastRunAt`, `lastInvoiceId`. |

There is no "invoices created by a schedule" table on purpose: the generated invoice
is a normal `invoices` row (so payments, PDFs and reports need no special case) and the
schedule records the last one it issued. `startDate` doubles as the anchor day-of-month,
so a retainer anchored on the 31st bills on 28/29 Feb and returns to the 31st in March.
Generation is idempotent per occurrence because `nextRunDate` advances as each invoice is
written; a run that was missed simply catches up (bounded to 12 invoices per run).

## Custom fields

| Collection | Purpose |
| --- | --- |
| `customFields` | One row per tenant-defined field: `entity` (`client` \| `project` \| `invoice`), mutable `label`, immutable `key`, `type` (`text` \| `textarea` \| `number` \| `date` \| `select` \| `checkbox` \| `url` \| `email`), `options[]` for dropdowns, `required`, `help`, `order`. |

Answers are **not** a separate collection: they live on the record itself as
`client.custom[key] = "string"`, which keeps reads to a single document. Values are
always strings (`"true"` for a ticked checkbox, `""` for unanswered), `key` is unique
per entity and capped at 25 fields per entity, and deleting a definition never rewrites
existing records — the orphaned value is simply ignored until the same key is re-added.
`normalizeCustomKey()` turns "VAT number" into `vat_number`, so the key is stable even
when the label is renamed later.

## Indexes

`_id` is the only index MongoDB builds for you, so `src/lib/store/mongo.ts` creates
the rest once per process, in the background, on first connect:

| Index | Serves |
| --- | --- |
| `{ userId: 1 }` on every tenant collection (clients, projects, tasks, invoices, quotations, payments, expenses, leads, deals, tickets, interactions, contacts, products, notes, activity, notifications, campaigns, messages, timeEntries, attachments, kbArticles, customFields, automationRules, automationRuns, recurringInvoices, auditLogs, webhooks, emails) | `store.list(kind, userId)` — the tenant-scoped read used by the list pages and the unread badge |
| `{ userId: 1, status: 1 }` on `invoices`, `tasks`, `recurringInvoices` | status tabs on the list pages and the schedule runner |
| `{ userId: 1, readAt: 1 }`, `{ userId: 1, createdAt: -1 }` on `notifications` | unread count and the newest-first feed |
| `{ clientId: 1 }` on `invoices`, `quotations`, `projects` | client detail pages and the invoice list |
| `{ projectId: 1 }` on `tasks` | project detail pages |
| `{ invoiceId: 1 }` on `payments` | an invoice's payment history |
| `{ userId: 1, createdAt: -1 }` on `activity` | the dashboard feed |
| `{ email: 1 }` on `users` | login lookup |

Index builds are fire-and-forget: a page never waits on them, and a build that fails
(read-only credentials, for example) only costs speed, never correctness.
