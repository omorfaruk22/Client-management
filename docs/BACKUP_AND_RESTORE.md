# Backup and restore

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
