/**
 * Restores a logical backup written by scripts/backup.mts.
 *
 *   npx tsx scripts/restore.mts backups/backup-….json --dry-run
 *   npx tsx scripts/restore.mts backups/backup-….json
 *
 * Documents are written by id, so restoring over an existing database is
 * idempotent rather than duplicating rows.
 */
import { readFile } from "node:fs/promises";
import { getStore, KINDS } from "../src/lib/store";

const file = process.argv[2];
const dryRun = process.argv.includes("--dry-run");
if (!file) {
  console.error("Usage: npx tsx scripts/restore.mts <backup.json> [--dry-run]");
  process.exit(1);
}

const payload = JSON.parse(await readFile(file, "utf8")) as {
  format?: string;
  documents?: number;
  collections?: Record<string, Array<{ id?: string }>>;
};

if (payload.format !== "clientdesk-backup/1" || !payload.collections) {
  console.error("[restore] not a ClientDesk backup file");
  process.exit(1);
}

const store = await getStore();
const validKinds = new Set<string>(Object.values(KINDS));
let restored = 0;
let skipped = 0;

for (const [kind, rows] of Object.entries(payload.collections)) {
  if (!validKinds.has(kind)) {
    console.warn(`[restore] unknown collection ${kind} — skipped`);
    skipped += rows.length;
    continue;
  }
  for (const row of rows) {
    if (!row?.id) {
      skipped += 1;
      continue;
    }
    if (!dryRun) await store.put(kind as never, row as never);
    restored += 1;
  }
}

console.log(
  `[restore] ${dryRun ? "would restore" : "restored"} ${restored} documents, skipped ${skipped}, driver=${store.driver}`,
);
