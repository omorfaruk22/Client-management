# Backup and restore

## Logical backup (works on both drivers) — verified

`scripts/backup.mts` walks every collection through the store abstraction, so the same
command dumps MongoDB Atlas or the local SQLite fallback. `scripts/restore.mts` writes
documents back by id, which makes re-running a restore idempotent instead of duplicating
rows.

```bash
npx tsx scripts/backup.mts                      # backups/backup-<timestamp>.json
npx tsx scripts/backup.mts --out /tmp/db.json
npx tsx scripts/restore.mts /tmp/db.json --dry-run
npx tsx scripts/restore.mts /tmp/db.json        # real restore
```

**Drill performed in this workspace:** 166 documents across 27 collections were dumped,
restored into an empty database (`CLIENTDESK_DB_PATH=/tmp/restore-test.db`), then
re-dumped — equal document counts per collection, and a sampled invoice round-tripped
byte-identical including its line items.

Backups are `backups/*.json` and are git-ignored; store them outside the repo (S3,
object storage, or `mongodump` archives below).

## Atlas (production)

```bash
# Dump the whole database
mongodump --uri "$MONGODB_URI" --db client_management --out backup/$(date +%F)

# Restore into a fresh database
mongorestore --uri "$MONGODB_URI" --nsFrom 'client_management.*' \
  --nsTo 'client_management_restored.*' backup/2026-12-02/client_management
```

Atlas M10+ clusters can use continuous cloud backups; on the free tier schedule
`mongodump` from a machine with network access.

## Local SQLite

```bash
cp data/app.db backup/app-$(date +%F).db
```

## Restore drill

1. Restore to a side database.
2. Point a preview deployment at it with `MONGODB_DB=client_management_restored`.
3. Check `/api/health`, sign in, spot-check invoices, payments and the audit log.
4. Only then swap the production database name.

## Retention

Recommended: daily for 14 days, weekly for 8 weeks, monthly for a year. Backups
contain personal data — store them encrypted and restrict access.
