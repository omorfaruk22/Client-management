"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { hashPassword, requirePermission } from "@/lib/auth";
import {
  countUsers,
  createRole,
  createUser,
  deleteRole,
  findUserByEmail,
  logAudit,
  updateRole,
  updateUser,
} from "@/lib/repo";
import { permissionList } from "@/lib/permissions";

const revalidate = () => revalidatePath("/", "layout");

const str = (form: FormData, key: string) => {
  const value = String(form.get(key) ?? "").trim();
  return value.length ? value : null;
};

export async function inviteUserAction(form: FormData) {
  const actor = await requirePermission("users.write");
  const name = str(form, "name");
  const email = str(form, "email")?.toLowerCase() ?? null;
  const password = String(form.get("password") ?? "");

  if (!name) redirect("/team?error=name");
  if (!email) redirect("/team?error=email");
  if (password.length < 8) redirect("/team?error=password");
  if (await findUserByEmail(email)) redirect("/team?error=taken");

  const user = await createUser({
    name: name!,
    email: email!,
    passwordHash: await hashPassword(password),
    roleId: str(form, "roleId"),
    department: str(form, "department"),
    company: actor.company,
  });

  await logAudit({
    userId: actor.id,
    userName: actor.name,
    module: "users",
    action: "create",
    recordId: user.id,
    message: `Added ${user.name} (${user.email}) to the team`,
  });
  revalidate();
  redirect("/team?saved=invited");
}

export async function setUserRoleAction(form: FormData) {
  const actor = await requirePermission("users.write");
  const userId = String(form.get("id") ?? "");
  const roleId = str(form, "roleId");
  await updateUser(userId, { roleId });
  await logAudit({
    userId: actor.id,
    userName: actor.name,
    module: "users",
    action: "role",
    recordId: userId,
    message: `Changed a teammate's role`,
  });
  revalidate();
}

export async function setUserStatusAction(form: FormData) {
  const actor = await requirePermission("users.write");
  const userId = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "active");
  if (userId === actor.id) redirect("/team?error=self");

  await updateUser(userId, {
    status: status === "inactive" ? "inactive" : "active",
  });
  await logAudit({
    userId: actor.id,
    userName: actor.name,
    module: "users",
    action: "status",
    recordId: userId,
    message: `Set a teammate ${status}`,
  });
  revalidate();
}

export async function setUserDepartmentAction(form: FormData) {
  const actor = await requirePermission("users.write");
  const userId = String(form.get("id") ?? "");
  await updateUser(userId, { department: str(form, "department") });
  await logAudit({
    userId: actor.id,
    userName: actor.name,
    module: "users",
    action: "update",
    recordId: userId,
    message: "Updated a teammate's department",
  });
  revalidate();
}

export async function createRoleAction(form: FormData) {
  const actor = await requirePermission("roles.write");
  const name = str(form, "name");
  if (!name) redirect("/roles?error=name");

  const selected = permissionList().filter(
    (permission) => form.get(`perm:${permission}`) === "on",
  );

  const role = await createRole({
    key: name!.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 40),
    name: name!,
    description: str(form, "description") ?? "",
    permissions: selected,
  });

  await logAudit({
    userId: actor.id,
    userName: actor.name,
    module: "roles",
    action: "create",
    recordId: role.id,
    message: `Created role “${role.name}”`,
  });
  revalidate();
  redirect("/roles?saved=created");
}

export async function updateRolePermissionsAction(form: FormData) {
  const actor = await requirePermission("roles.write");
  const roleId = String(form.get("id") ?? "");
  const selected = permissionList().filter(
    (permission) => form.get(`perm:${permission}`) === "on",
  );
  await updateRole(roleId, { permissions: selected });
  await logAudit({
    userId: actor.id,
    userName: actor.name,
    module: "roles",
    action: "update",
    recordId: roleId,
    message: "Updated role permissions",
  });
  revalidate();
  redirect("/roles?saved=permissions");
}

export async function deleteRoleAction(form: FormData) {
  const actor = await requirePermission("roles.write");
  const roleId = String(form.get("id") ?? "");
  const ok = await deleteRole(roleId);
  if (ok) {
    await logAudit({
      userId: actor.id,
      userName: actor.name,
      module: "roles",
      action: "delete",
      recordId: roleId,
      message: "Deleted a custom role",
    });
  }
  revalidate();
  redirect("/roles");
}
