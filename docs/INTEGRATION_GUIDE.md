# Integration guide

## Current state

There are **no outbound integrations wired yet** — no SMTP, WhatsApp, SMS,
payment gateway or Cloudinary credentials exist in this deployment, so nothing is
claimed to work. What exists is the seam where they plug in.

## Where to plug in

| Need | Seam |
| --- | --- |
| Send invoice/quotation email | `recordPayment`/invoice actions → queue an outbound email after the audit write |
| File uploads (logos, receipts) | a `files` collection + an S3/Cloudinary client behind `DocStore`-style interface |
| Payment gateway callback | `POST /api/webhooks/<provider>` → verify signature → `recordPayment()` (already idempotent per reference if you de-duplicate on `reference`) |
| Real-time notifications | Server-Sent Events route or a Socket.IO service; Vercel functions are request-scoped, so a hosted pub/sub is required |
| Automation rules | a `workflows` collection evaluated inside the mutation actions, with delayed steps on a queue (Redis/BullMQ) |

## Guardrails for anything financial

1. Verify the provider signature before writing.
2. Store the provider reference and de-duplicate on it.
3. Write the audit entry in the same request as the money movement.
4. Never let an AI feature move money, delete records or send messages unattended.
