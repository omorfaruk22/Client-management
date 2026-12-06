import assert from "node:assert/strict";
import test from "node:test";
import { cachedStore, resetStoreCache, storeCacheStats } from "../src/lib/store/cache";
import type { Doc, DocStore, Kind } from "../src/lib/store/types";

/**
 * The read cache sits in front of every repository query, so its three
 * promises have to hold: repeated reads do not hit the database, a write is
 * visible immediately, and callers cannot corrupt what the next reader gets.
 */

function fakeStore(rows: Record<string, Doc[]>) {
  const calls = { all: 0, list: 0, put: 0, remove: 0 };
  const store: DocStore = {
    driver: "sqlite",
    async all<T extends Doc>(kind: Kind) {
      calls.all += 1;
      return (rows[kind] ?? []).map((row) => ({ ...row })) as T[];
    },
    async list<T extends Doc>(kind: Kind, userId: string) {
      calls.list += 1;
      return (rows[kind] ?? [])
        .filter((row) => row.userId === userId)
        .map((row) => ({ ...row })) as T[];
    },
    async get<T extends Doc>(kind: Kind, id: string) {
      return ((rows[kind] ?? []).find((row) => row.id === id) ?? null) as T | null;
    },
    async put(kind: Kind, doc: Doc) {
      calls.put += 1;
      rows[kind] = [...(rows[kind] ?? []).filter((row) => row.id !== doc.id), doc];
    },
    async remove(kind: Kind, id: string) {
      calls.remove += 1;
      rows[kind] = (rows[kind] ?? []).filter((row) => row.id !== id);
    },
    async nextSeq() {
      return 1;
    },
  };
  return { store, calls };
}

const clients: Doc[] = [
  { id: "c1", userId: "u1", name: "Acme" },
  { id: "c2", userId: "u2", name: "Globex" },
];

test("a repeated collection read is served from the cache", async () => {
  process.env.STORE_CACHE_MS = "5000";
  resetStoreCache();
  const { store, calls } = fakeStore({ clients });
  const cached = cachedStore(store);

  const first = await cached.all("clients");
  const second = await cached.all("clients");

  assert.equal(first.length, 2);
  assert.deepEqual(second, first);
  assert.equal(calls.all, 1, "second read must not reach the store");
  assert.equal(storeCacheStats().hits, 1);
  assert.equal(storeCacheStats().misses, 1);
});

test("concurrent identical reads share one database round trip", async () => {
  process.env.STORE_CACHE_MS = "5000";
  resetStoreCache();
  const { store, calls } = fakeStore({ clients });
  const cached = cachedStore(store);

  const [a, b, c] = await Promise.all([
    cached.all("clients"),
    cached.all("clients"),
    cached.all("clients"),
  ]);

  assert.equal(calls.all, 1);
  assert.deepEqual(a, b);
  assert.deepEqual(b, c);
});

test("a write is visible on the very next read", async () => {
  process.env.STORE_CACHE_MS = "5000";
  resetStoreCache();
  const { store, calls } = fakeStore({ clients });
  const cached = cachedStore(store);

  await cached.all("clients");
  await cached.put("clients", { id: "c3", userId: "u1", name: "Initech" });
  const after = await cached.all("clients");

  assert.equal(after.length, 3);
  assert.equal(calls.all, 2, "the write must invalidate the cached collection");
  assert.ok(after.some((row) => row.id === "c3"));
});

test("removing a row invalidates the collection too", async () => {
  process.env.STORE_CACHE_MS = "5000";
  resetStoreCache();
  const { store } = fakeStore({ clients });
  const cached = cachedStore(store);

  await cached.all("clients");
  await cached.remove("clients", "c1");
  const after = await cached.all("clients");

  assert.equal(after.length, 1);
  assert.equal(after[0].id, "c2");
});

test("mutating a returned row does not poison the cache", async () => {
  process.env.STORE_CACHE_MS = "5000";
  resetStoreCache();
  const { store } = fakeStore({ clients });
  const cached = cachedStore(store);

  const first = await cached.all<Doc>("clients");
  first[0].name = "mutated";
  first.pop();

  const second = await cached.all<Doc>("clients");
  assert.equal(second.length, 2);
  assert.equal(second[0].name, "Acme");
});

test("user-scoped reads are cached per user", async () => {
  process.env.STORE_CACHE_MS = "5000";
  resetStoreCache();
  const { store, calls } = fakeStore({ clients });
  const cached = cachedStore(store);

  const one = await cached.list<Doc>("clients", "u1");
  const two = await cached.list<Doc>("clients", "u2");
  await cached.list("clients", "u1");

  assert.deepEqual(one.map((row) => row.id), ["c1"]);
  assert.deepEqual(two.map((row) => row.id), ["c2"]);
  assert.equal(calls.list, 2, "u1 is cached after its first read; u2 is its own entry");
});

test("STORE_CACHE_MS=0 disables the cache entirely", async () => {
  process.env.STORE_CACHE_MS = "0";
  resetStoreCache();
  const { store, calls } = fakeStore({ clients });
  const cached = cachedStore(store);

  await cached.all("clients");
  await cached.all("clients");

  assert.equal(calls.all, 2);
  assert.equal(storeCacheStats().enabled, false);
  delete process.env.STORE_CACHE_MS;
});
