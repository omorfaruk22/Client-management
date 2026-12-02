import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

// Isolated SQLite database, set before the store module is evaluated.
const DB_PATH = join(tmpdir(), `clientdesk-refresh-${process.pid}.db`);
process.env.CLIENTDESK_DB_PATH = DB_PATH;
delete process.env.MONGODB_URI;

interface Api {
  getStore: typeof import("../src/lib/store").getStore;
  KINDS: typeof import("../src/lib/store/types").KINDS;
  RefreshTokenError: typeof import("../src/lib/refresh").RefreshTokenError;
  hashRefreshToken: typeof import("../src/lib/refresh").hashRefreshToken;
  issueRefreshToken: typeof import("../src/lib/refresh").issueRefreshToken;
  listRefreshTokens: typeof import("../src/lib/refresh").listRefreshTokens;
  revokeAllForUser: typeof import("../src/lib/refresh").revokeAllForUser;
  revokeRefreshToken: typeof import("../src/lib/refresh").revokeRefreshToken;
  rotateRefreshToken: typeof import("../src/lib/refresh").rotateRefreshToken;
}

let cached: Promise<Api> | null = null;

/** Loaded lazily so CLIENTDESK_DB_PATH is in place before the store resolves. */
function api(): Promise<Api> {
  if (!cached) {
    cached = (async () => {
      const store = await import("../src/lib/store");
      const types = await import("../src/lib/store/types");
      const refresh = await import("../src/lib/refresh");
      return {
        getStore: store.getStore,
        KINDS: types.KINDS,
        RefreshTokenError: refresh.RefreshTokenError,
        hashRefreshToken: refresh.hashRefreshToken,
        issueRefreshToken: refresh.issueRefreshToken,
        listRefreshTokens: refresh.listRefreshTokens,
        revokeAllForUser: refresh.revokeAllForUser,
        revokeRefreshToken: refresh.revokeRefreshToken,
        rotateRefreshToken: refresh.rotateRefreshToken,
      };
    })();
  }
  return cached;
}

test.after(async () => {
  await api();
  for (const suffix of ["", "-wal", "-shm"]) rmSync(`${DB_PATH}${suffix}`, { force: true });
});

test("issued tokens are random and only their hash is stored", async () => {
  const { getStore, KINDS, RefreshTokenError, hashRefreshToken, issueRefreshToken, listRefreshTokens, revokeAllForUser, revokeRefreshToken, rotateRefreshToken } = await api();

  const first = await issueRefreshToken("user-hash", { userAgent: "test/1.0" });
  const second = await issueRefreshToken("user-hash");

  assert.notEqual(first.token, second.token);
  assert.notEqual(first.record.tokenHash, first.token);
  assert.equal(first.record.tokenHash, hashRefreshToken(first.token));
  assert.match(first.record.tokenHash, /^[0-9a-f]{64}$/);
  assert.equal(first.record.familyId, first.record.familyId);
  assert.notEqual(first.record.familyId, second.record.familyId);
  assert.ok(new Date(first.record.expiresAt) > new Date(first.record.createdAt));

  // Nothing in the persisted rows leaks the raw token.
  const store = await getStore();
  const rows = await store.all<Record<string, unknown> & { id: string }>(KINDS.refreshTokens);
  const serialised = JSON.stringify(rows);
  assert.equal(serialised.includes(first.token), false);
  assert.equal(serialised.includes(second.token), false);
});

test("rotation returns a new token in the same family and retires the old one", async () => {
  const { getStore, KINDS, RefreshTokenError, hashRefreshToken, issueRefreshToken, listRefreshTokens, revokeAllForUser, revokeRefreshToken, rotateRefreshToken } = await api();

  const start = await issueRefreshToken("user-rotate");
  const next = await rotateRefreshToken(start.token);

  assert.notEqual(next.token, start.token);
  assert.equal(next.familyId, start.record.familyId);
  assert.equal(next.userId, "user-rotate");

  const store = await getStore();
  const old = await store.get<{ id: string; rotatedAt: string | null; rotatedTo: string | null }>(
    KINDS.refreshTokens,
    start.record.id,
  );
  assert.ok(old?.rotatedAt, "old token must be marked as rotated");
  assert.equal(old?.rotatedTo, next.record.id);

  // The replacement is itself usable.
  const third = await rotateRefreshToken(next.token);
  assert.equal(third.familyId, start.record.familyId);
});

test("replaying a rotated token revokes the whole family", async () => {
  const { getStore, KINDS, RefreshTokenError, hashRefreshToken, issueRefreshToken, listRefreshTokens, revokeAllForUser, revokeRefreshToken, rotateRefreshToken } = await api();

  const start = await issueRefreshToken("user-replay");
  const second = await rotateRefreshToken(start.token);

  await assert.rejects(
    () => rotateRefreshToken(start.token),
    (error: unknown) => {
      assert.ok(error instanceof RefreshTokenError);
      assert.equal(error.code, "reused");
      return true;
    },
  );

  // The live token in that family is dead too, so a stolen copy cannot survive.
  await assert.rejects(
    () => rotateRefreshToken(second.token),
    (error: unknown) => {
      assert.ok(error instanceof RefreshTokenError);
      assert.equal(error.code, "revoked");
      return true;
    },
  );

  const summary = await listRefreshTokens("user-replay");
  assert.equal(summary.length, 2);
  assert.ok(summary.every((row) => row.state === "revoked"));
  assert.ok(summary.every((row) => row.active === false));
});

test("logout revokes the family and leaves other sessions alone", async () => {
  const { getStore, KINDS, RefreshTokenError, hashRefreshToken, issueRefreshToken, listRefreshTokens, revokeAllForUser, revokeRefreshToken, rotateRefreshToken } = await api();

  const laptop = await issueRefreshToken("user-logout");
  const phone = await issueRefreshToken("user-logout");

  assert.equal(await revokeRefreshToken(laptop.token), true);
  assert.equal(await revokeRefreshToken(laptop.token), true);

  await assert.rejects(
    () => rotateRefreshToken(laptop.token),
    (error: unknown) => error instanceof RefreshTokenError && error.code === "revoked",
  );

  const stillValid = await rotateRefreshToken(phone.token);
  assert.equal(stillValid.userId, "user-logout");

  assert.equal(await revokeRefreshToken("not-a-real-token"), false);
});

test("unknown and expired tokens are rejected", async () => {
  const { getStore, KINDS, RefreshTokenError, hashRefreshToken, issueRefreshToken, listRefreshTokens, revokeAllForUser, revokeRefreshToken, rotateRefreshToken } = await api();

  await assert.rejects(
    () => rotateRefreshToken("definitely-not-issued-here"),
    (error: unknown) => error instanceof RefreshTokenError && error.code === "invalid",
  );

  const expired = await issueRefreshToken("user-expired");
  const store = await getStore();
  await store.put(KINDS.refreshTokens, {
    ...expired.record,
    expiresAt: new Date(Date.now() - 1000).toISOString(),
  });

  await assert.rejects(
    () => rotateRefreshToken(expired.token),
    (error: unknown) => error instanceof RefreshTokenError && error.code === "expired",
  );

  const summary = (await listRefreshTokens("user-expired")).find((row) => row.id === expired.record.id);
  assert.equal(summary?.state, "revoked");
});

test("revokeAllForUser kills every session for that user only", async () => {
  const { getStore, KINDS, RefreshTokenError, hashRefreshToken, issueRefreshToken, listRefreshTokens, revokeAllForUser, revokeRefreshToken, rotateRefreshToken } = await api();

  const a = await issueRefreshToken("user-all");
  const b = await issueRefreshToken("user-all");
  const other = await issueRefreshToken("user-untouched");

  assert.ok((await revokeAllForUser("user-all")) >= 2);

  for (const token of [a.token, b.token]) {
    await assert.rejects(
      () => rotateRefreshToken(token),
      (error: unknown) => error instanceof RefreshTokenError && error.code === "revoked",
    );
  }

  const survivor = await rotateRefreshToken(other.token);
  assert.equal(survivor.userId, "user-untouched");
});
