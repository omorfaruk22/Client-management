import Database from "better-sqlite3";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Doc, DocStore, Kind } from "./types";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS docs (
  kind TEXT NOT NULL,
  id TEXT NOT NULL,
  user_id TEXT,
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (kind, id)
);
CREATE INDEX IF NOT EXISTS idx_docs_kind_user ON docs(kind, user_id);
CREATE TABLE IF NOT EXISTS counters (
  name TEXT PRIMARY KEY,
  value INTEGER NOT NULL
);
`;

const globalForDb = globalThis as unknown as { __sqlite?: Database.Database };

/**
 * Serverless platforms (Vercel) expose a read-only project directory, so the
 * fallback file has to live in the writable temp directory there. Data is not
 * durable in that mode — set MONGODB_URI for real persistence.
 */
function databaseFile() {
  if (process.env.DATABASE_FILE) return process.env.DATABASE_FILE;
  if (process.env.VERCEL) return path.join(os.tmpdir(), "clientdesk", "app.db");
  return process.env.CLIENTDESK_DB_PATH ?? path.join(process.cwd(), "data", "app.db");
}

function open() {
  const file = databaseFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.exec(SCHEMA);
  return db;
}

function connection() {
  if (!globalForDb.__sqlite) globalForDb.__sqlite = open();
  return globalForDb.__sqlite;
}

const parse = <T,>(raw: string) => JSON.parse(raw) as T;

export function createSqliteStore(): DocStore {
  return {
    driver: "sqlite",

    async all<T extends Doc>(kind: Kind) {
      const rows = connection()
        .prepare(`SELECT data FROM docs WHERE kind = ?`)
        .all(kind) as { data: string }[];
      return rows.map((r) => parse<T>(r.data));
    },

    async list<T extends Doc>(kind: Kind, userId: string) {
      const rows = connection()
        .prepare(`SELECT data FROM docs WHERE kind = ? AND user_id = ?`)
        .all(kind, userId) as { data: string }[];
      return rows.map((r) => parse<T>(r.data));
    },

    async get<T extends Doc>(kind: Kind, id: string) {
      const row = connection()
        .prepare(`SELECT data FROM docs WHERE kind = ? AND id = ?`)
        .get(kind, id) as { data: string } | undefined;
      return row ? parse<T>(row.data) : null;
    },

    async put(kind: Kind, doc: Doc) {
      connection()
        .prepare(
          `INSERT INTO docs (kind, id, user_id, data, updated_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(kind, id) DO UPDATE SET
             user_id = excluded.user_id,
             data = excluded.data,
             updated_at = excluded.updated_at`,
        )
        .run(
          kind,
          doc.id,
          (doc.userId as string | undefined) ?? null,
          JSON.stringify(doc),
          new Date().toISOString(),
        );
    },

    async remove(kind: Kind, id: string) {
      connection()
        .prepare(`DELETE FROM docs WHERE kind = ? AND id = ?`)
        .run(kind, id);
    },

    async nextSeq(name: string) {
      const db = connection();
      db.prepare(
        `INSERT INTO counters (name, value) VALUES (?, 1)
         ON CONFLICT(name) DO UPDATE SET value = value + 1`,
      ).run(name);
      const row = db
        .prepare(`SELECT value FROM counters WHERE name = ?`)
        .get(name) as { value: number };
      return row.value;
    },
  };
}
