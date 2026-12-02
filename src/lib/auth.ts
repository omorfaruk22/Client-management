import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getUserById, touchLastLogin } from "./repo";
import { can } from "./permissions";
import type { UserWithRole } from "./types";

const COOKIE_NAME = "cms_session";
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
