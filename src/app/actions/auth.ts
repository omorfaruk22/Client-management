"use server";

import { redirect } from "next/navigation";
import {
  clearPendingTwoFactorCookie,
  clearRefreshCookie,
  clearSessionCookie,
  createPendingTwoFactorToken,
  createSessionToken,
  getPendingTwoFactorUser,
  hashPassword,
  markLogin,
  setPendingTwoFactorCookie,
  setRefreshCookie,
  setSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import {
  consumeBackupCode,
  consumePasswordReset,
  createPasswordReset,
  getTwoFactorState,
  getPasswordHash,
  setPasswordHash,
} from "@/lib/repo";
import { resetEmail, sendEmail } from "@/lib/email";
import { verifyTotp } from "@/lib/totp";
import {
  countUsers,
  createUser,
  findUserByEmail,
  findRoleByKey,
  logAudit,
} from "@/lib/repo";
import { DEMO_EMAIL, ensureDemoData, ensureSystemRoles } from "@/lib/seed";
import { issueRefreshToken } from "@/lib/refresh";

export type AuthState = { error?: string; info?: string } | null;

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function loginAction(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "Email and password are required." };
  }

  let user = await findUserByEmail(email);

  // On serverless hosts each instance has its own ephemeral fallback store,
  // so recreate the demo workspace if this instance has not seeded yet.
  if (!user && email.trim().toLowerCase() === DEMO_EMAIL) {
    await ensureDemoData();
    user = await findUserByEmail(email);
  }

  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    return { error: "Those credentials don't match our records." };
  }

  if (user.twoFactorEnabled && user.twoFactorSecret) {
    await setPendingTwoFactorCookie(await createPendingTwoFactorToken(user.id));
    redirect("/login/2fa");
  }

  return completeLogin(user.id, user.name, "password");
}

async function completeLogin(
  userId: string,
  name: string,
  method: string,
): Promise<never> {
  await markLogin(userId);
  await clearPendingTwoFactorCookie();
  await logAudit({
    userId,
    userName: name,
    module: "auth",
    action: "login",
    recordId: userId,
    message: `${name} signed in (${method})`,
  });
  await setSessionCookie(await createSessionToken(userId));
  // A rotating refresh token sits next to the session so the REST API can
  // mint fresh access tokens, and logout can kill the whole family.
  const { headers } = await import("next/headers");
  const requestHeaders = await headers();
  const refresh = await issueRefreshToken(userId, {
    userAgent: requestHeaders.get("user-agent"),
  });
  await setRefreshCookie(refresh.token, refresh.expiresIn);
  redirect("/");
}

/** Second step: a 6-digit TOTP code or one of the recovery codes. */
export async function verifyTwoFactorAction(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const user = await getPendingTwoFactorUser();
  if (!user) {
    return { error: "Your sign-in attempt expired. Start again." };
  }

  const raw = String(formData.get("code") ?? "").trim();
  if (!raw) return { error: "Enter the 6-digit code from your authenticator app." };

  const state = await getTwoFactorState(user.id);
  if (!state?.enabled || !state.secret) {
    return { error: "Two-factor authentication is not configured for this account." };
  }

  if (verifyTotp(state.secret, raw)) {
    await completeLogin(user.id, user.name, "password + 2FA");
  }

  const normalised = raw.toUpperCase().replace(/\s/g, "");
  const usedBackup = await consumeBackupCode(user.id, normalised, verifyPassword);
  if (usedBackup) {
    await logAudit({
      userId: user.id,
      userName: user.name,
      module: "auth",
      action: "login",
      recordId: user.id,
      message: `${user.name} signed in with a recovery code`,
    });
    await logAudit({
      userId: user.id,
      userName: user.name,
      module: "auth",
      action: "2fa-backup-code",
      recordId: user.id,
      message: "A two-factor recovery code was used and invalidated",
    });
    await completeLogin(user.id, user.name, "recovery code");
  }

  return { error: "That code is not valid. Codes rotate every 30 seconds." };
}

export async function cancelTwoFactorAction() {
  await clearPendingTwoFactorCookie();
  await clearSessionCookie();
  redirect("/login?cancelled=1");
}

/* Authenticated security settings ------------------------------------- */

export type SecurityState = { error?: string; success?: string; codes?: string[] } | null;

export async function changePasswordAction(
  _prev: SecurityState,
  formData: FormData,
): Promise<SecurityState> {
  const session = await import("@/lib/auth").then((mod) => mod.getCurrentUser());
  if (!session) redirect("/login");

  const current = String(formData.get("currentPassword") ?? "");
  const next = String(formData.get("newPassword") ?? "");
  const confirm = String(formData.get("confirmPassword") ?? "");

  if (next.length < 8) return { error: "Use at least 8 characters for the new password." };
  if (next !== confirm) return { error: "The two new passwords do not match." };

  const hash = await getPasswordHash(session.id);
  if (!hash || !(await verifyPassword(current, hash))) {
    return { error: "Your current password is incorrect." };
  }

  await setPasswordHash(session.id, await hashPassword(next));
  await logAudit({
    userId: session.id,
    userName: session.name,
    module: "auth",
    action: "password-change",
    recordId: session.id,
    message: `${session.name} changed their password`,
  });
  return { success: "Password updated." };
}

export async function registerAction(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const company = String(formData.get("company") ?? "").trim();

  if (name.length < 2) return { error: "Please enter your full name." };
  if (!emailPattern.test(email)) return { error: "Enter a valid email address." };
  if (password.length < 8)
    return { error: "Use at least 8 characters for your password." };

  if (await findUserByEmail(email)) {
    return { error: "An account with this email already exists." };
  }

  // First account owns the workspace; everyone else starts as an employee.
  await ensureSystemRoles();
  const isFirstUser = (await countUsers()) === 0;
  const role = await findRoleByKey(isFirstUser ? "super_admin" : "employee");

  const user = await createUser({
    name,
    email,
    passwordHash: await hashPassword(password),
    company: company || null,
    roleId: role?.id ?? null,
  });

  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "auth",
    action: "register",
    recordId: user.id,
    message: `${user.name} created an account`,
  });

  await setSessionCookie(await createSessionToken(user.id));
  redirect("/");
}

/* Password reset (public) --------------------------------------------- */

const appOrigin = () =>
  process.env.APP_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

export async function requestPasswordResetAction(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();

  // Always answer the same way — a reset form must not reveal who has an account.
  if (email) {
    const user = await findUserByEmail(email);
    if (user) {
      const { token } = await createPasswordReset(user.id);
      const rendered = resetEmail(`${appOrigin()}/login/reset/${token}`);
      await sendEmail({
        userId: user.id,
        to: user.email,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        kind: "password-reset",
        entityType: "user",
        entityId: user.id,
        entityLabel: "Password reset",
      });
    }
  }

  return {
    info: "If that address has an account, a reset link is on its way. The link lasts one hour.",
  };
}

export async function resetPasswordAction(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const token = String(formData.get("token") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  if (password.length < 8) return { error: "Use at least 8 characters." };
  if (password !== confirm) return { error: "The two passwords do not match." };

  const reset = await consumePasswordReset(token);
  if (!reset) return { error: "This link is invalid or has expired. Request a new one." };

  await setPasswordHash(reset.userId, await hashPassword(password));
  await logAudit({
    userId: reset.userId,
    userName: "Password reset",
    module: "auth",
    action: "password-reset",
    recordId: reset.userId,
    message: "Password changed through a one-time reset link",
  });

  redirect("/login?reset=1");
}
