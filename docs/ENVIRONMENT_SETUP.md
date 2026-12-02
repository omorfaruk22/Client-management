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
