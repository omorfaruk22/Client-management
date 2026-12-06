# Environment setup

| Variable | Required | Example | Notes |
| --- | --- | --- | --- |
| `MONGODB_URI` | production | `mongodb+srv://user:pass@cluster0.xxx.mongodb.net/?retryWrites=true&w=majority` | Falls back to SQLite when missing/unreachable |
| `MONGODB_DB` | production | `client_management` | Defaults to the database in the URI |
| `AUTH_SECRET` | yes | 64 hex chars | Rotating invalidates all sessions |
| `DATABASE_FILE` | local only | `data/app.db` | SQLite path |

`.env` is git-ignored; `.env.example` documents the shape. Never commit real
credentials, and rotate any secret pasted into a chat.

## Health checks

- `GET /api/health` → driver, mongo error (redacted), user count.
- The login screen shows a warning banner when Vercel is running on SQLite.

## Optional: email delivery (Resend or Gmail)

| Variable | Meaning |
| --- | --- |
| `RESEND_API_KEY` | Preferred transport — HTTPS, verified domain, real deliverability |
| `GMAIL_USER` | Gmail / Google Workspace address used for SMTP when Resend is absent |
| `GMAIL_APP_PASSWORD` | 16-character App Password from `myaccount.google.com/apppasswords` (requires 2-Step Verification). The account password is rejected by Google over SMTP |
| `GMAIL_SMTP_HOST`, `GMAIL_SMTP_PORT`, `GMAIL_SMTP_SECURE` | Optional overrides; defaults `smtp.gmail.com`, `465`, `true` |
| `EMAIL_FROM` | From header, e.g. `ClientDesk <billing@yourdomain.com>` |
| `HEALTH_PROBE_TOKEN` | Random secret for the ops probes: `GET /api/health?probe=email&token=…` runs an SMTP AUTH check that sends nothing, `?probe=store` reports per-collection store timings and read-cache counters |
| `STORE_CACHE_MS` | How long the in-process read cache keeps a collection (default `10000`; `0` disables). Writes always invalidate the entry immediately |

Order of precedence is Resend → Gmail SMTP → queued. Gmail limits a personal account to
roughly 500 recipients a day, so treat it as a development/fallback transport.

### Function region

`vercel.json` pins the functions to `bom1` so they run next to the Atlas cluster:

```json
{ "regions": ["bom1"] }
```

Get this wrong and every query pays a cross-continent round trip — measured with
`/api/health?probe=store` on this workspace, one collection read costs ~187 ms from the
default `iad1` and 1–4 ms from `bom1`. Pick the Vercel region nearest the cluster's
cloud region (Atlas shows it on the cluster overview): `ap-south-1` → `bom1`,
`ap-southeast-1` → `sin1`, `eu-central-1` → `fra1`, `us-east-1` → `iad1`.

## Required for the scheduler

| Variable | Meaning |
| --- | --- |
| `CRON_SECRET` | Bearer token Vercel Cron sends to `GET /api/cron/recurring` (any 24+ char random string). Without it the endpoint refuses every call with 401. |

## Optional: attachment storage (Cloudinary)

| Variable | Meaning |
| --- | --- |
| `CLOUDINARY_URL` | `cloudinary://<api_key>:<api_secret>@<cloud_name>` (single variable form) |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Same thing split into three variables |

With credentials the upload action signs a request (`SHA-1` of the sorted params plus
the secret), posts it to `https://api.cloudinary.com/v1_1/<cloud>/auto/upload`, stores
the returned `secure_url`/`public_id` and redirects `/api/files/<id>` to the CDN.
Without them attachments stay inline as base64 (4 MB ceiling). A failed upload aborts
the save — it is never recorded as a stored document.
