"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import {
  createProject,
  deleteProject,
  updateProject,
} from "@/lib/repo";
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

export async function createProjectAction(form: FormData) {
  const user = await requireUser();
  const data = readProjectForm(form);
  if (!data.clientId) redirect("/projects/new?error=client");
  const project = await createProject(user.id, data);
  revalidate();
  redirect(`/projects/${project.id}`);
}

export async function updateProjectAction(form: FormData) {
  const user = await requireUser();
  const projectId = String(form.get("id") ?? "");
  const data = readProjectForm(form);
  await updateProject(user.id, projectId, data);
  revalidate();
  redirect(`/projects/${projectId}`);
}

export async function setProjectStatusAction(form: FormData) {
  const user = await requireUser();
  const projectId = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "planning") as ProjectStatus;
  await updateProject(user.id, projectId, {
    status: STATUSES.includes(status) ? status : "planning",
  });
  revalidate();
}

export async function deleteProjectAction(form: FormData) {
  const user = await requireUser();
  await deleteProject(user.id, String(form.get("id") ?? ""));
  revalidate();
  redirect("/projects");
}
