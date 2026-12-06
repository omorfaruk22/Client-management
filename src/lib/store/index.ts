import { cachedStore } from "./cache";
import { createMongoStore } from "./mongo";
import { createSqliteStore } from "./sqlite";
import type { DocStore } from "./types";

export type { Doc, DocStore, Kind } from "./types";
export { KINDS } from "./types";
export { storeCacheStats, resetStoreCache } from "./cache";

let cached: Promise<DocStore> | null = null;

/** Last Mongo failure, exposed by /api/health for diagnostics. */
export let lastMongoError: string | null = null;

const redact = (message: string) =>
  message.replace(/\/\/[^@/]*@/g, "//***:***@").slice(0, 300);

async function resolveStore(): Promise<DocStore> {
  if (process.env.MONGODB_URI) {
    try {
      const store = createMongoStore();
      // Force a real round-trip so we know Atlas is actually reachable.
      await store.nextSeq("__healthcheck");
      console.info("[store] using MongoDB");
      return store;
    } catch (error) {
      lastMongoError = redact(
        error instanceof Error ? `${error.name}: ${error.message}` : String(error),
      );
      console.warn(
        "[store] MongoDB unreachable, falling back to the local SQLite store.",
        lastMongoError,
      );
    }
  }
  console.info("[store] using local SQLite store");
  return createSqliteStore();
}

/**
 * Returns a singleton store (cached across hot reloads), wrapped in the short
 * read cache so repeated collection scans inside one render — and rapid page
 * to page navigation — do not hit the database again.
 */
export function getStore(): Promise<DocStore> {
  if (!cached) {
    cached = resolveStore().then(cachedStore);
    cached.catch(() => {
      cached = null;
    });
  }
  return cached;
}
