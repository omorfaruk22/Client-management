import { createMongoStore } from "./mongo";
import { createSqliteStore } from "./sqlite";
import type { DocStore } from "./types";

export type { Doc, DocStore, Kind } from "./types";
export { KINDS } from "./types";

let cached: Promise<DocStore> | null = null;

async function resolveStore(): Promise<DocStore> {
  if (process.env.MONGODB_URI) {
    try {
      const store = createMongoStore();
      // Force a real round-trip so we know Atlas is actually reachable.
      await store.nextSeq("__healthcheck");
      console.info("[store] using MongoDB");
      return store;
    } catch (error) {
      console.warn(
        "[store] MongoDB unreachable, falling back to the local SQLite store.",
        error instanceof Error ? error.message : error,
      );
    }
  }
  console.info("[store] using local SQLite store");
  return createSqliteStore();
}

/** Returns a singleton store (cached across hot reloads). */
export function getStore(): Promise<DocStore> {
  if (!cached) cached = resolveStore();
  return cached;
}
