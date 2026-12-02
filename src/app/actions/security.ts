"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  getCurrentUser,
  hashPassword,
  requireUser,
  setRefreshCookie,
  verifyPassword,
} from "@/lib/auth";
import { issueRefreshToken, revokeAllForUser } from "@/lib/refresh";
import {
  disableTwoFactor,
  enableTwoFactor,
  getPasswordHash,
  getTwoFactorState,
  logAudit,
  replaceBackupCodes,
} from "@/lib/repo";
import { generateBackupCodes, generateSecret, otpauthUri, verifyTotp } from "@/lib/totp";

export type SetupState =
  | { secret?: string; uri?: string; codes?: string[]; error?: string; success?: string }
  | null;

const hashCodes = (codes: string[]) => Promise.all(codes.map((code) => hashPassword(code)));

export async function startTwoFactorAction(
  _prev: SetupState,
  _formData: FormData,
): Promise<SetupState> {
  const user = await requireUser();
  const existing = await getTwoFactorState(user.id);
  if (existing?.enabled) return { error: "Two-factor authentication is already on." };

  const secret = generateSecret();
  return { secret, uri: otpauthUri(user.email, secret) };
}

export async function enableTwoFactorAction(
  _prev: SetupState,
  formData: FormData,
): Promise<SetupState> {
  const user = await requireUser();
  const secret = String(formData.get("secret") ?? "").trim();
  const code = String(formData.get("code") ?? "").trim();

  if (!secret) return { error: "Start the setup again to get a fresh key." };
  if (!verifyTotp(secret, code)) {
    return { secret, uri: otpauthUri(user.email, secret), error: "That code did not match. Try the next one." };
  }

  const codes = generateBackupCodes();
  await enableTwoFactor(user.id, secret, await hashCodes(codes));
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "auth",
    action: "2fa-enable",
    recordId: user.id,
    message: `${user.name} enabled two-factor authentication`,
  });
  revalidatePath("/settings");
  return { codes, success: "Two-factor authentication is on." };
}

export async function disableTwoFactorAction(
  _prev: SetupState,
  formData: FormData,
): Promise<SetupState> {
  const user = await requireUser();
  const password = String(formData.get("password") ?? "");
  const hash = await getPasswordHash(user.id);
  if (!hash || !(await verifyPassword(password, hash))) {
    return { error: "Enter your current password to turn 2FA off." };
  }

  await disableTwoFactor(user.id);
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "auth",
    action: "2fa-disable",
    recordId: user.id,
    message: `${user.name} disabled two-factor authentication`,
  });
  revalidatePath("/settings");
  return { success: "Two-factor authentication is off." };
}

export async function regenerateBackupCodesAction(
  _prev: SetupState,
  formData: FormData,
): Promise<SetupState> {
  const user = await requireUser();
  const state = await getTwoFactorState(user.id);
  if (!state?.enabled || !state.secret) return { error: "Two-factor authentication is not on." };

  const code = String(formData.get("code") ?? "").trim();
  if (!verifyTotp(state.secret, code)) return { error: "That code is not valid." };

  const codes = generateBackupCodes();
  await replaceBackupCodes(user.id, await hashCodes(codes));
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "auth",
    action: "2fa-recovery",
    recordId: user.id,
    message: "Backup codes regenerated; the previous set no longer works",
  });
  return { codes, success: "New recovery codes generated." };
}

/** Used by the sign-in page when someone lands there already authenticated. */
export async function currentUserOrRedirect() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** "Sign out everywhere": kills every refresh family, then issues a fresh one for this browser. */
export async function revokeOtherSessionsAction() {
  const user = await requireUser();
  const revoked = await revokeAllForUser(user.id, "signed out from security settings");

  const { headers } = await import("next/headers");
  const requestHeaders = await headers();
  const refresh = await issueRefreshToken(user.id, {
    userAgent: requestHeaders.get("user-agent"),
  });
  await setRefreshCookie(refresh.token, refresh.expiresIn);

  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "auth",
    action: "revoke-sessions",
    recordId: user.id,
    message: `${user.name} signed out of ${revoked} refresh token(s) from security settings`,
  });

  revalidatePath("/settings");
  redirect("/settings?saved=sessions");
}
