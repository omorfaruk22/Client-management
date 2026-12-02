"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import {
  createTimeEntry,
  deleteTimeEntry,
  getRunningTimeEntry,
  getTimeEntry,
  logAudit,
  startTimeEntry,
  stopTimeEntry,
} from "@/lib/repo";
import { parseDurationInput } from "@/lib/time";

const RATE_TO_CENTS = (value: number) => Math.max(0, Math.round(value * 100));

export async function startTimerAction(form: FormData) {
  const user = await requirePermission("time.write");

  const projectId = String(form.get("projectId") ?? "").trim() || null;
  const taskId = String(form.get("taskId") ?? "").trim() || null;
  const description = String(form.get("description") ?? "").trim() || "Untitled work";
  const billable = form.get("billable") !== "off";
  const rateCents = RATE_TO_CENTS(Number(form.get("hourlyRate") ?? 0));

  const entry = await startTimeEntry({
    userId: user.id,
    ownerId: user.id,
    ownerName: user.name,
    projectId,
    taskId,
    description,
    billable,
    hourlyRateCents: rateCents,
  });

  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "time",
    action: "start",
    recordId: entry.id,
    message: `Started a timer: ${description}`,
  });

  revalidatePath("/time");
  redirect("/time?saved=started");
}

export async function stopTimerAction(form: FormData) {
  const user = await requirePermission("time.write");
  const entryId = String(form.get("id") ?? "");
  const running = await getRunningTimeEntry(user.id);
  const target = entryId || running?.id || "";

  const entry = await stopTimeEntry(target, user.id);
  if (!entry) redirect("/time?error=no-timer");

  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "time",
    action: "stop",
    recordId: entry.id,
    message: `Stopped the timer at ${Math.round(entry.durationSeconds / 60)} minute(s)`,
  });

  revalidatePath("/time");
  redirect("/time?saved=stopped");
}

export async function logTimeAction(form: FormData) {
  const user = await requirePermission("time.write");

  const projectId = String(form.get("projectId") ?? "").trim() || null;
  const taskId = String(form.get("taskId") ?? "").trim() || null;
  const description = String(form.get("description") ?? "").trim();
  const date = String(form.get("date") ?? "").trim();
  const duration = parseDurationInput(
    String(form.get("hours") ?? "0"),
    String(form.get("minutes") ?? "0"),
  );

  if (!description) redirect("/time?error=description");
  if (!duration) redirect("/time?error=duration");
  if (!date || Number.isNaN(Date.parse(date))) redirect("/time?error=date");

  const entry = await createTimeEntry({
    userId: user.id,
    ownerId: user.id,
    ownerName: user.name,
    projectId,
    taskId,
    description,
    startedAt: new Date(`${date}T09:00:00.000Z`).toISOString(),
    durationSeconds: duration,
    billable: form.get("billable") !== "off",
    hourlyRateCents: RATE_TO_CENTS(Number(form.get("hourlyRate") ?? 0)),
  });

  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "time",
    action: "log",
    recordId: entry.id,
    message: `Logged ${Math.round(entry.durationSeconds / 60)} minute(s) on ${description}`,
  });

  revalidatePath("/time");
  redirect("/time?saved=logged");
}

export async function deleteTimeAction(form: FormData) {
  const user = await requirePermission("time.manage");
  const entryId = String(form.get("id") ?? "");
  const entry = await getTimeEntry(entryId);

  if (entry) {
    if (entry.ownerId !== user.id) {
      // Deleting someone else's entry requires manage; their own only write.
      await requirePermission("time.manage");
    }
    await deleteTimeEntry(entryId);
    await logAudit({
      userId: user.id,
      userName: user.name,
      module: "time",
      action: "delete",
      recordId: entryId,
      message: `Deleted a ${Math.round(entry.durationSeconds / 60)} minute time entry (${entry.description})`,
    });
  }

  revalidatePath("/time");
  redirect("/time?saved=deleted");
}
