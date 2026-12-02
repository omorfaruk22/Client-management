"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { logAudit } from "@/lib/repo";
import {
  createProject,
  deleteProject,
  listCustomFields,
  updateProject,
} from "@/lib/repo";
import { mergeCustomValues, readCustomValues } from "@/lib/custom-fields";
import type { ProjectStatus } from "@/lib/types";
import { toCents } from "@/lib/utils";

const revalidate = () => {
  revalidatePath("/", "layout");
};

const str = (form: FormData, key: string) => {
  const value = String(form.get(key) ?? "").trim();
  return value.length ? value : null;
};

const STATUSES: ProjectStatus[] = [
  "planning",
  "in_progress",
  "review",
  "completed",
  "on_hold",
];

function readProjectForm(form: FormData) {
  const status = String(form.get("status") ?? "planning") as ProjectStatus;
  return {
    clientId: String(form.get("clientId") ?? ""),
    name: str(form, "name") ?? "Untitled project",
    description: str(form, "description"),
    status: STATUSES.includes(status) ? status : ("planning" as ProjectStatus),
    budgetCents: toCents(form.get("budget")),
    startDate: str(form, "startDate"),
    dueDate: str(form, "dueDate"),
  };
}

async function readProjectCustom(form: FormData) {
  const defs = await listCustomFields("project");
  const { values, errors } = readCustomValues(defs, form);
  return { values: mergeCustomValues(defs, values), errors };
}

export async function createProjectAction(form: FormData) {
  const user = await requirePermission("projects.write");
  const data = readProjectForm(form);
  if (!data.clientId) redirect("/projects/new?error=client");
  const custom = await readProjectCustom(form);
  if (custom.errors.length > 0) {
    redirect(
      `/projects/new?error=custom&fields=${encodeURIComponent(custom.errors.join(","))}`,
    );
  }
  const project = await createProject(user.id, { ...data, custom: custom.values });
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "projects",
    action: "create",
    recordId: project.id,
    message: `Created project “${project.name}”`,
  });
  revalidate();
  redirect(`/projects/${project.id}`);
}

export async function updateProjectAction(form: FormData) {
  const user = await requirePermission("projects.write");
  const projectId = String(form.get("id") ?? "");
  const data = readProjectForm(form);
  const custom = await readProjectCustom(form);
  if (custom.errors.length > 0) {
    redirect(
      `/projects/${projectId}/edit?error=custom&fields=${encodeURIComponent(custom.errors.join(","))}`,
    );
  }
  await updateProject(user.id, projectId, { ...data, custom: custom.values });
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "projects",
    action: "update",
    recordId: projectId,
    message: `Updated project “${data.name}”`,
  });
  revalidate();
  redirect(`/projects/${projectId}`);
}

export async function setProjectStatusAction(form: FormData) {
  const user = await requirePermission("projects.write");
  const projectId = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "planning") as ProjectStatus;
  await updateProject(user.id, projectId, {
    status: STATUSES.includes(status) ? status : "planning",
  });
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "projects",
    action: "status",
    recordId: projectId,
    message: `Project moved to ${status.replace("_", " ")}`,
  });
  revalidate();
}

export async function deleteProjectAction(form: FormData) {
  const user = await requirePermission("projects.write");
  const projectId = String(form.get("id") ?? "");
  await deleteProject(user.id, projectId);
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "projects",
    action: "delete",
    recordId: projectId,
    message: "Deleted a project",
  });
  revalidate();
  redirect("/projects");
}
