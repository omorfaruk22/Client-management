/**
 * Logical backup of every collection through the store abstraction, so the same
 * script works against MongoDB Atlas and the local SQLite fallback.
 *
 *   npx tsx scripts/backup.mts                 # writes backups/backup-<stamp>.json
 *   npx tsx scripts/backup.mts --out my.json
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { getStore, KINDS } from "../src/lib/store";

const arg = (name: string) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? null : process.argv[index + 1] ?? null;
};

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const out = arg("out") ?? path.join("backups", `backup-${stamp}.json`);

const store = await getStore();
const collections: Record<string, unknown[]> = {};
let documents = 0;

for (const kind of Object.values(KINDS)) {
  const rows = await store.all(kind);
  collections[kind] = rows;
  documents += rows.length;
}

const payload = {
  format: "clientdesk-backup/1",
  createdAt: new Date().toISOString(),
  driver: store.driver,
  documents,
  counts: Object.fromEntries(Object.entries(collections).map(([kind, rows]) => [kind, rows.length])),
  collections,
};

await mkdir(path.dirname(out), { recursive: true });
await writeFile(out, JSON.stringify(payload, null, 2), "utf8");

console.log(`[backup] ${documents} documents from ${Object.keys(collections).length} collections`);
console.log(`[backup] driver=${store.driver} file=${out} bytes=${JSON.stringify(payload).length}`);
