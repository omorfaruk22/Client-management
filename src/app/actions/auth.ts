"use server";

import { redirect } from "next/navigation";
import {
  createSessionToken,
  hashPassword,
  markLogin,
  setSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import {
  countUsers,
  createUser,
  findUserByEmail,
  findRoleByKey,
  logAudit,
} from "@/lib/repo";
import { DEMO_EMAIL, ensureDemoData, ensureSystemRoles } from "@/lib/seed";

export type AuthState = { error?: string } | null;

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

  await markLogin(user.id);
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "auth",
    action: "login",
    recordId: user.id,
    message: `${user.name} signed in`,
  });
  await setSessionCookie(await createSessionToken(user.id));
  redirect("/");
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
