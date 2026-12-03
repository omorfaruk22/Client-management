# Integration guide

## Outbound webhooks (live)

Every mutation that matters fans out signed JSON to the endpoints you register in
**Integrations** (`/integrations`).

| Event | Fired from |
| --- | --- |
| `invoice.created` | invoice create + repeat |
| `payment.received` | payment recording (refunds excluded) |
| `invoice.paid` | payment that clears the balance |
| `quotation.accepted` | quotation status → accepted |
| `ticket.created` | support ticket create |
| `client.created` | client create |

Request shape:

```
POST <your url>
x-clientdesk-event: invoice.created
x-clientdesk-timestamp: 1796213000
x-clientdesk-signature: v1=<hex HMAC-SHA256(secret, `${timestamp}.${rawBody}`)>
content-type: application/json

{"id":"evt_…","event":"invoice.created","createdAt":"…","data":{…}}
```

Verify with `verifyWebhookSignature()` in `src/lib/signing.ts` (constant-time compare +
300-second replay window). Delivery rules: 5-second timeout, one attempt per event,
every attempt stored in `webhookDeliveries` with status code, duration and error, and a
**Retry** button in the UI re-sends the exact stored payload (attempt counter increments).

## Email

`src/lib/email.ts` renders branded HTML and stores **every** message in the `emails`
collection before attempting delivery.

- Provider selection lives in `src/lib/email-transport.ts` and is shared with campaigns:
  **Resend** (`RESEND_API_KEY`, HTTPS) wins when set, otherwise **Gmail SMTP**
  (`GMAIL_USER` + `GMAIL_APP_PASSWORD`, `smtp.gmail.com:465`).
- With neither, the message stays `queued` with an explicit reason, so nothing is
  silently dropped. The outbox is visible at `/integrations` and every row can be retried.
- Failures keep the provider's own words (`HTTP 403: domain is not verified`,
  `535-5.7.8 Username and Password not accepted`), which is how a wrong App Password
  surfaces instead of vanishing.
- **Gmail specifics:** you must turn on 2-Step Verification and create a 16-character
  App Password at `myaccount.google.com/apppasswords`. The account password does not
  work over SMTP. The account is also rate-limited (roughly 500 recipients a day, and
  lower per minute), so use Resend on a verified domain for real campaigns.
- Verify credentials from production without sending anything:
  `curl "$APP_URL/api/health?probe=email&token=$HEALTH_PROBE_TOKEN"` →
  `{ ok, provider, user, error }`.
- `providerId` on the outbox row stores Resend's message id or the SMTP `Message-ID`.
- Covered flows: invoice email, payment receipt, overdue reminder, password reset, test.
- `APP_URL` (e.g. `https://your-app.vercel.app`) is used to build absolute links inside
  emails — without it links fall back to `http://localhost:3000`.

## Invoice email

`src/lib/invoice-mail.ts` is the link between the templates and the outbox:

| Kind | Use |
| --- | --- |
| `invoice` | "Email" on an invoice — total, balance, due date and a link. A successful send also promotes a `draft` invoice to `sent`. |
| `reminder` | "Remind" appears once the due date has passed and a balance remains. |
| `receipt` | Ticked while recording a payment; never sent for a refund. |

A missing client address or an unconfigured provider is reported on the page
(`mail-failed` / `mail-queued`) and in the outbox with the provider's own words —
`invoice` status is only changed when a provider actually accepted the message.

## Scheduled job: recurring invoices

`GET /api/cron/recurring` is the daily job (Vercel Cron, 06:00 UTC, see `vercel.json`):

1. generates every recurring invoice whose `nextRunDate` is due (catch-up bounded to
   12 per run, occurrence limits respected),
2. emails those whose schedule has "email the client" enabled,
3. refreshes overdue notifications and `invoice.overdue` automations for every user.

```bash
curl -s "$APP_URL/api/cron/recurring" -H "Authorization: Bearer $CRON_SECRET"
# or, while debugging:  curl -s "$APP_URL/api/cron/recurring?token=$CRON_SECRET"
```

The response is a summary — `invoicesCreated`, `generated[]`, `emails[]`, `finished[]`,
`errors[]`, `overdueNotifications`. Missing or wrong `CRON_SECRET` is a 401. The job is
idempotent: running it repeatedly on the same day issues nothing extra. "Run due now"
on `/invoices/recurring` calls the same code path, which is what the E2E test uses.

## Password reset

`/forgot-password` issues a 32-byte token (stored as a SHA-256 hash, 60-minute TTL,
single use) and emails the link. The response is identical whether or not the address
exists, so the form cannot be used to enumerate accounts.

## Still not wired (no credentials, not faked)

SSO/OAuth providers, WhatsApp Business API, SMS gateways, Cloudinary/S3 uploads
(documents are stored in MongoDB instead), Stripe/SSLCommerz callbacks, and real-time
sockets (Vercel functions are request-scoped, so this needs a hosted pub/sub).

## Where to plug the rest in

| Need | Seam |
| --- | --- |
| Payment gateway callback | `POST /api/webhooks/<provider>` → verify signature → `recordPayment()` (de-duplicate on `reference`) |
| File uploads to S3/Cloudinary | replace the base64 body in `createAttachment()`; the permission-checked `/api/files/[id]` route stays |
| Real-time notifications | SSE route + hosted pub/sub; webhooks already give you a push seam |

## Guardrails for anything financial

1. Verify the provider signature before writing.
2. Store the provider reference and de-duplicate on it.
3. Write the audit entry in the same request as the money movement.
4. Never let an AI feature move money, delete records or send messages unattended.

## Campaigns & messaging channels (email / SMS / WhatsApp)

`/campaigns` sends one message to a whole audience. Flow for every recipient:

1. `campaignRecipients()` resolves the audience for the chosen channel — records
   with no usable address are skipped, duplicates collapse to one message.
2. A `messages` row is written with `status = queued`.
3. `deliverMessage()` posts to the provider **if** its env vars are set.
4. The row becomes `sent` (with provider id) or `failed` (with the HTTP error).
   Without credentials it stays `queued`, and the UI says so.

| Channel | Env vars | Provider call |
| --- | --- | --- |
| Email | `RESEND_API_KEY`, **or** `GMAIL_USER` + `GMAIL_APP_PASSWORD` (+ `EMAIL_FROM`) | `POST https://api.resend.com/emails` or SMTP `smtp.gmail.com:465` |
| SMS | `SMS_GATEWAY_URL`, `SMS_GATEWAY_TOKEN`, optional `SMS_SENDER_ID` | `POST $SMS_GATEWAY_URL` with `{to, message, sender}` |
| WhatsApp | `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` | `POST https://graph.facebook.com/v21.0/{phoneId}/messages` |

Personalise copy with `{{first_name}}` and `{{name}}`. Message bodies are plain
text: WhatsApp Cloud only accepts free-form text inside a 24-hour customer window,
so for cold audiences create an approved template in Meta first.

The **Send one message** card on the same page queues a single message per channel
so you can prove credentials before blasting an audience.

## Live notifications (Server-Sent Events)

`GET /api/stream/notifications` requires a session and streams:

```
retry: 5000

event: notifications
data: {"unread":4,"latestAt":"…","latestTitle":"Invoice INV-2026-0005 is overdue","latestKind":"payment"}

: keep-alive
```

Each connection re-reads the user's notifications every 5 s **on the server** and only
pushes a frame when the unread count or newest row changes; comment frames keep proxies
from closing an idle stream. The stream closes itself at 240 s (below the 300 s function
limit) and `EventSource` reconnects automatically. `LiveNotificationBadge` in the app
shell consumes it, so the bell updates without a page refresh.

Verified locally: 401 without a session, `text/event-stream` with a session, and a new
notification created while connected arrived as a second frame (`unread` 4 → 5).

> WebSockets are not possible on Vercel functions; SSE is the transport that survives
> serverless. For a long-lived Node/Redis deployment, swap this route for Socket.IO —
> the client component only needs the event name and payload shape.
