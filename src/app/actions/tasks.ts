"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createTask, deleteTask, updateTask } from "@/lib/repo";
import type { TaskPriority, TaskStatus } from "@/lib/types";

const revalidate = () => {
  revalidatePath("/", "layout");
};

const str = (form: FormData, key: string) => {
  const value = String(form.get(key) ?? "").trim();
  return value.length ? value : null;
};

const STATUSES: TaskStatus[] = ["todo", "in_progress", "done"];
const PRIORITIES: TaskPriority[] = ["low", "medium", "high"];

export async function createTaskAction(form: FormData) {
  const user = await requireUser();
  const title = String(form.get("title") ?? "").trim();
  if (!title) return;
  const status = String(form.get("status") ?? "todo") as TaskStatus;
  const priority = String(form.get("priority") ?? "medium") as TaskPriority;

  await createTask(user.id, {
    title,
    description: str(form, "description"),
    clientId: str(form, "clientId"),
    projectId: str(form, "projectId"),
    status: STATUSES.includes(status) ? status : "todo",
    priority: PRIORITIES.includes(priority) ? priority : "medium",
    dueDate: str(form, "dueDate"),
  });
  revalidate();
}

export async function updateTaskAction(form: FormData) {
  const user = await requireUser();
  const taskId = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "") as TaskStatus;
  const priority = String(form.get("priority") ?? "") as TaskPriority;

  await updateTask(user.id, taskId, {
    title: str(form, "title") ?? undefined,
    description: form.has("description") ? str(form, "description") : undefined,
    clientId: form.has("clientId") ? str(form, "clientId") : undefined,
    projectId: form.has("projectId") ? str(form, "projectId") : undefined,
    dueDate: form.has("dueDate") ? str(form, "dueDate") : undefined,
    ...(STATUSES.includes(status) ? { status } : {}),
    ...(PRIORITIES.includes(priority) ? { priority } : {}),
  });
  revalidate();
}

export async function toggleTaskAction(form: FormData) {
  const user = await requireUser();
  const taskId = String(form.get("id") ?? "");
  const current = String(form.get("current") ?? "todo") as TaskStatus;
  await updateTask(user.id, taskId, {
    status: current === "done" ? "todo" : "done",
  });
  revalidate();
}

export async function setTaskStatusAction(form: FormData) {
  const user = await requireUser();
  const taskId = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "todo") as TaskStatus;
  await updateTask(user.id, taskId, {
    status: STATUSES.includes(status) ? status : "todo",
  });
  revalidate();
}

export async function deleteTaskAction(form: FormData) {
  const user = await requireUser();
  await deleteTask(user.id, String(form.get("id") ?? ""));
  revalidate();
}
