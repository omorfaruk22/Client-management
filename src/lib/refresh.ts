/**
 * Refresh tokens with rotation and reuse detection.
 *
 * Rules (same behaviour in the web app and the REST API):
 *  - Only the SHA-256 hash of a token is stored, never the token itself.
 *  - Every token belongs to a *family*. Refreshing hands back a brand-new token
 *    and marks the old one as rotated.
 *  - If an already-rotated token is presented again (replay / stolen copy), the
 *    whole family is revoked immediately and the request is rejected.
 *  - Logout revokes the family, so a copied token dies with the session.
 */

import { createHash, randomBytes, randomUUID } from "node:crypto";
import { getStore } from "./store";
import { KINDS } from "./store/types";
import type { Doc } from "./store/types";

export type RefreshFailure = "invalid" | "expired" | "revoked" | "reused";

export class RefreshTokenError extends Error {
  readonly code: RefreshFailure;

  constructor(code: RefreshFailure, message: string) {
    super(message);
    this.name = "RefreshTokenError";
    this.code = code;
  }
}

export interface RefreshTokenRecord extends Doc {
  userId: string;
  tokenHash: string;
  familyId: string;
  createdAt: string;
  expiresAt: string;
  rotatedAt: string | null;
  rotatedTo: string | null;
  revokedAt: string | null;
  revokedReason: string | null;
  userAgent: string | null;
}

export interface IssuedRefreshToken {
  token: string;
  record: RefreshTokenRecord;
  expiresIn: number;
}

const DEFAULT_TTL_DAYS = 30;

function ttlDays() {
  const raw = Number(process.env.REFRESH_TTL_DAYS);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_TTL_DAYS;
}

export function hashRefreshToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function newToken() {
  return randomBytes(32).toString("base64url");
}

export function refreshExpiry(days = ttlDays()) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

async function findByToken(token: string) {
  const store = await getStore();
  const rows = await store.all<RefreshTokenRecord>(KINDS.refreshTokens);
  const hash = hashRefreshToken(token);
  return rows.find((row) => row.tokenHash === hash) ?? null;
}

async function persist(userId: string, familyId: string, userAgent: string | null): Promise<IssuedRefreshToken> {
  const store = await getStore();
  const token = newToken();
  const record: RefreshTokenRecord = {
    id: randomUUID(),
    userId,
    tokenHash: hashRefreshToken(token),
    familyId,
    createdAt: new Date().toISOString(),
    expiresAt: refreshExpiry(),
    rotatedAt: null,
    rotatedTo: null,
    revokedAt: null,
    revokedReason: null,
    userAgent,
  };
  await store.put(KINDS.refreshTokens, record);
  const days = ttlDays();
  return { token, record, expiresIn: Math.round(days * 24 * 60 * 60) };
}

/** Starts a new token family for a user (one per sign-in). */
export async function issueRefreshToken(
  userId: string,
  options: { userAgent?: string | null; familyId?: string } = {},
): Promise<IssuedRefreshToken> {
  const familyId = options.familyId ?? randomUUID();
  return persist(userId, familyId, options.userAgent ?? null);
}

async function revokeFamilyNow(familyId: string, reason: string) {
  const store = await getStore();
  const rows = await store.all<RefreshTokenRecord>(KINDS.refreshTokens);
  const at = new Date().toISOString();
  for (const row of rows) {
    if (row.familyId !== familyId || row.revokedAt) continue;
    await store.put(KINDS.refreshTokens, { ...row, revokedAt: at, revokedReason: reason });
  }
}

/**
 * Exchanges a refresh token for a new pair. Returns the replacement token and
 * the user it belongs to; throws RefreshTokenError when the token is not usable.
 */
export async function rotateRefreshToken(
  token: string,
  options: { userAgent?: string | null } = {},
): Promise<IssuedRefreshToken & { userId: string; familyId: string }> {
  const store = await getStore();
  const current = await findByToken(token);
  if (!current) throw new RefreshTokenError("invalid", "Refresh token is not recognised");

  if (current.rotatedAt) {
    // The token was already exchanged: either a replay attack or a stolen copy.
    await revokeFamilyNow(current.familyId, "refresh token replay");
    throw new RefreshTokenError("reused", "Refresh token was already used; the session family has been revoked");
  }
  if (current.revokedAt) {
    throw new RefreshTokenError("revoked", `Refresh token was revoked (${current.revokedReason ?? "revoked"})`);
  }
  if (new Date(current.expiresAt).getTime() <= Date.now()) {
    await store.put(KINDS.refreshTokens, {
      ...current,
      revokedAt: new Date().toISOString(),
      revokedReason: "expired",
    });
    throw new RefreshTokenError("expired", "Refresh token has expired, sign in again");
  }

  const next = await persist(
    current.userId,
    current.familyId,
    options.userAgent ?? current.userAgent ?? null,
  );
  await store.put(KINDS.refreshTokens, {
    ...current,
    rotatedAt: new Date().toISOString(),
    rotatedTo: next.record.id,
  });
  return { ...next, userId: current.userId, familyId: current.familyId };
}

/** Logout: kills the whole family the presented token belongs to. */
export async function revokeRefreshToken(token: string, reason = "logout"): Promise<boolean> {
  const current = await findByToken(token);
  if (!current) return false;
  await revokeFamilyNow(current.familyId, reason);
  return true;
}

/** Admin / security use: kill every family a user owns. */
export async function revokeAllForUser(userId: string, reason = "revoked by admin"): Promise<number> {
  const store = await getStore();
  const rows = await store.all<RefreshTokenRecord>(KINDS.refreshTokens);
  const at = new Date().toISOString();
  let count = 0;
  for (const row of rows) {
    if (row.userId !== userId || row.revokedAt) continue;
    await store.put(KINDS.refreshTokens, { ...row, revokedAt: at, revokedReason: reason });
    count += 1;
  }
  return count;
}

export interface RefreshTokenSummary {
  id: string;
  familyId: string;
  createdAt: string;
  expiresAt: string;
  userAgent: string | null;
  active: boolean;
  state: "active" | "rotated" | "revoked" | "expired";
}

/** One row per live device (a token family), newest first. */
export async function listActiveSessions(userId: string) {
  const rows = await listRefreshTokens(userId);
  const families = new Map<string, RefreshTokenSummary & { devices: number }>();
  for (const row of rows) {
    const existing = families.get(row.familyId);
    if (!existing) {
      families.set(row.familyId, { ...row, devices: 1 });
      continue;
    }
    existing.devices += 1;
    if (row.state === "active") {
      existing.active = true;
      existing.state = "active";
      existing.expiresAt = row.expiresAt;
      existing.userAgent = row.userAgent;
    }
  }
  return [...families.values()]
    .filter((row) => row.active)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Read-only view used by the security page — never exposes hashes. */
export async function listRefreshTokens(userId: string): Promise<RefreshTokenSummary[]> {
  const store = await getStore();
  const rows = await store.all<RefreshTokenRecord>(KINDS.refreshTokens);
  return rows
    .filter((row) => row.userId === userId)
    .map((row) => {
      const expired = new Date(row.expiresAt).getTime() <= Date.now();
      const state: RefreshTokenSummary["state"] = row.revokedAt
        ? "revoked"
        : row.rotatedAt
          ? "rotated"
          : expired
            ? "expired"
            : "active";
      return {
        id: row.id,
        familyId: row.familyId,
        createdAt: row.createdAt,
        expiresAt: row.expiresAt,
        userAgent: row.userAgent ?? null,
        active: state === "active",
        state,
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
