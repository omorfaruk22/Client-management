import type { Doc, DocStore, Kind } from "./types";

/**
 * A small read-through cache wrapped around whichever store is active.
 *
 * Why: the repository layer reads whole collections (`all(kind)`) in ~100
 * places, and a single dashboard render touches the same `clients` /
 * `invoices` collections from several helpers. That means the same
 * `find({}).limit(5000)` round trip can run five times for one page. Caching
 * the result for a few seconds collapses those duplicates, and it also makes
 * quick back-to-back navigations free.
 *
 * Correctness:
 *  - every write (`put` / `remove`) drops the cache for that kind, so a page
 *    rendered right after a mutation always sees the new state;
 *  - concurrent identical reads share one in-flight promise;
 *  - callers get shallow copies of the rows, so mutating a result (the repo
 *    sorts and filters freely) can never poison what the next reader sees;
 *  - `STORE_CACHE_MS=0` turns it off, and it is off under `NODE_ENV=test`
 *    unless a test opts in explicitly.
 */

const DEFAULT_TTL_MS = 10_000;
const MAX_ENTRIES = 256;

function ttlMs() {
  const raw = process.env.STORE_CACHE_MS;
  if (raw !== undefined && raw !== "") {
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : DEFAULT_TTL_MS;
  }
  return process.env.NODE_ENV === "test" ? 0 : DEFAULT_TTL_MS;
}

type Bucket = { at: number; rows: Doc[] };

const cache = new Map<string, Bucket>();
const inflight = new Map<string, Promise<Doc[]>>();
const stats = { hits: 0, misses: 0, writes: 0, inflightJoined: 0 };

const clone = <T extends Doc>(rows: Doc[]): T[] =>
  rows.map((row) => ({ ...row })) as T[];

function bucketKey(kind: Kind, userId?: string) {
  return userId ? `${kind}\u0000${userId}` : `${kind}\u0000*`;
}

function remember(key: string, rows: Doc[]) {
  if (cache.size >= MAX_ENTRIES && !cache.has(key)) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, { at: Date.now(), rows });
}

function cached(key: string): Doc[] | null {
  const hit = cache.get(key);
  if (!hit) return null;
  const ttl = ttlMs();
  if (ttl <= 0 || Date.now() - hit.at > ttl) {
    cache.delete(key);
    return null;
  }
  return hit.rows;
}

function invalidate(kind?: Kind) {
  stats.writes += 1;
  if (!kind) {
    cache.clear();
    return;
  }
  for (const key of [...cache.keys()]) {
    if (key.startsWith(`${kind}\u0000`)) cache.delete(key);
  }
}

/** Diagnostics for /api/health?probe=store. */
export function storeCacheStats() {
  return {
    enabled: ttlMs() > 0,
    ttlMs: ttlMs(),
    entries: new Set([...cache.keys()].map((key) => key.split("\u0000")[0])).size,
    ...stats,
  };
}

export function resetStoreCache() {
  cache.clear();
  inflight.clear();
  stats.hits = 0;
  stats.misses = 0;
  stats.writes = 0;
  stats.inflightJoined = 0;
}

export function cachedStore(store: DocStore): DocStore {
  const read = async <T extends Doc>(
    key: string,
    loader: () => Promise<T[]>,
  ): Promise<T[]> => {
    if (ttlMs() <= 0) return loader();

    const hit = cached(key);
    if (hit) {
      stats.hits += 1;
      return clone<T>(hit);
    }

    const running = inflight.get(key);
    if (running) {
      stats.inflightJoined += 1;
      stats.hits += 1;
      return clone<T>(await running);
    }

    stats.misses += 1;
    const pending = loader().then((rows) => {
      remember(key, rows);
      return rows;
    });
    inflight.set(key, pending as Promise<Doc[]>);
    try {
      return clone<T>(await pending);
    } finally {
      inflight.delete(key);
    }
  };

  return {
    driver: store.driver,

    all<T extends Doc>(kind: Kind) {
      return read<T>(bucketKey(kind), () => store.all<T>(kind));
    },

    list<T extends Doc>(kind: Kind, userId: string) {
      return read<T>(bucketKey(kind, userId), () => store.list<T>(kind, userId));
    },

    get: (kind, id) => store.get(kind, id),

    async put(kind: Kind, doc: Doc) {
      invalidate(kind);
      await store.put(kind, doc);
      invalidate(kind);
    },

    async remove(kind: Kind, id: string) {
      invalidate(kind);
      await store.remove(kind, id);
      invalidate(kind);
    },

    nextSeq: (name: string) => store.nextSeq(name),
  };
}
