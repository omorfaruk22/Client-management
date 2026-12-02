import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getUserById, touchLastLogin } from "./repo";
import { can } from "./permissions";
import type { UserWithRole } from "./types";

const COOKIE_NAME = "cms_session";
const PENDING_COOKIE = "cms_2fa_pending";
export const REFRESH_COOKIE = "cms_refresh";
const SECRET = new TextEncoder().encode(
  process.env.AUTH_SECRET ?? "dev-only-secret-please-change-1234567890",
);

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

export async function createSessionToken(userId: string) {
  return new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(SECRET);
}

export async function readSessionToken(token: string) {
  try {
    const { payload } = await jwtVerify(token, SECRET);
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

/** Short-lived proof that the password step succeeded but 2FA is still owed. */
export async function createPendingTwoFactorToken(userId: string) {
  return new SignJWT({ sub: userId, purpose: "2fa" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(SECRET);
}

export async function readPendingTwoFactorToken(token: string) {
  try {
    const { payload } = await jwtVerify(token, SECRET);
    if (payload.purpose !== "2fa" || typeof payload.sub !== "string") return null;
    return payload.sub;
  } catch {
    return null;
  }
}

export async function setPendingTwoFactorCookie(token: string) {
  const store = await cookies();
  store.set(PENDING_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 10,
  });
}

export async function clearPendingTwoFactorCookie() {
  const store = await cookies();
  store.delete(PENDING_COOKIE);
}

export async function getPendingTwoFactorUser() {
  const store = await cookies();
  const token = store.get(PENDING_COOKIE)?.value;
  if (!token) return null;
  const userId = await readPendingTwoFactorToken(token);
  if (!userId) return null;
  const user = await getUserById(userId);
  if (!user || user.status === "inactive") return null;
  return user;
}

export async function setSessionCookie(token: string) {
  const store = await cookies();
  store.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearSessionCookie() {
  const store = await cookies();
  store.delete(COOKIE_NAME);
}

/** Refresh token cookie: rotatable, httpOnly, and only its hash is stored. */
export async function setRefreshCookie(token: string, maxAge = 60 * 60 * 24 * 30) {
  const store = await cookies();
  store.set(REFRESH_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge,
  });
}

export async function readRefreshCookie() {
  const store = await cookies();
  return store.get(REFRESH_COOKIE)?.value ?? null;
}

export async function clearRefreshCookie() {
  const store = await cookies();
  store.delete(REFRESH_COOKIE);
}

export const getCurrentUser = cache(
  async (): Promise<UserWithRole | null> => {
    const store = await cookies();
    const token = store.get(COOKIE_NAME)?.value;
    if (!token) return null;
    const userId = await readSessionToken(token);
    if (!userId) return null;
    const user = await getUserById(userId);
    if (!user || user.status === "inactive") return null;
    return user;
  },
);

export async function requireUser(): Promise<UserWithRole> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** Loads the current user and stops the request unless they hold a permission. */
export async function requirePermission(
  permission: string,
): Promise<UserWithRole> {
  const user = await requireUser();
  if (!can(user.permissions, permission)) redirect("/?denied=1");
  return user;
}

export async function markLogin(userId: string) {
  await touchLastLogin(userId);
}
