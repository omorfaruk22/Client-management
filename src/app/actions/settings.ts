"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { hashPassword, requireUser, verifyPassword } from "@/lib/auth";
import {
  findUserByEmail,
  updateUser,
  updateUserPassword,
} from "@/lib/repo";
import { CURRENCIES } from "@/lib/utils";

export async function updateProfileAction(form: FormData) {
  const user = await requireUser();
  const name = String(form.get("name") ?? "").trim();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const company = String(form.get("company") ?? "").trim();
  const currency = String(form.get("currency") ?? "BDT");

  if (name.length < 2) redirect("/settings?error=name");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    redirect("/settings?error=email");

  const existing = await findUserByEmail(email);
  if (existing && existing.id !== user.id) redirect("/settings?error=taken");

  await updateUser(user.id, {
    name,
    email,
    company: company || null,
    currency: CURRENCIES.some((c) => c.code === currency) ? currency : "BDT",
  });
  revalidatePath("/", "layout");
  redirect("/settings?saved=profile");
}

export async function changePasswordAction(form: FormData) {
  const user = await requireUser();
  const current = String(form.get("current") ?? "");
  const next = String(form.get("next") ?? "");

  const record = await findUserByEmail(user.email);
  if (!record || !(await verifyPassword(current, record.passwordHash))) {
    redirect("/settings?error=current-password");
  }
  if (next.length < 8) redirect("/settings?error=password-length");

  await updateUserPassword(user.id, await hashPassword(next));
  redirect("/settings?saved=password");
}
