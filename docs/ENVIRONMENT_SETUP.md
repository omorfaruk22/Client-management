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
