"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { toCents, todayISO } from "@/lib/utils";
import {
  createRecurringSchedule,
  deleteRecurringSchedule,
  getRecurringSchedule,
  logAudit,
  updateRecurringSchedule,
} from "@/lib/repo";
import { runRecurringJob } from "@/lib/recurring-runner";
import type { ScheduleInput } from "@/lib/recurring";

const revalidate = () => revalidatePath("/", "layout");

const str = (form: FormData, key: string) => {
  const value = String(form.get(key) ?? "").trim();
  return value.length ? value : null;
};

/** Line items arrive as parallel arrays, same shape the invoice form posts. */
function readItems(form: FormData) {
  const descriptions = form.getAll("itemDescription").map(String);
  const quantities = form.getAll("itemQuantity").map(String);
  const prices = form.getAll("itemPrice");

  return descriptions.map((description, index) => ({
    description: description.trim(),
    quantity: Number.parseFloat(quantities[index] ?? "1") || 1,
    unitPriceCents: toCents(prices[index] as FormDataEntryValue | null),
  }));
}

function readSchedule(form: FormData): ScheduleInput {
  return {
    name: str(form, "name") ?? "",
    clientId: str(form, "clientId") ?? "",
    projectId: str(form, "projectId"),
    interval: str(form, "interval") ?? "monthly",
    startDate: str(form, "startDate") ?? todayISO(),
    dueInDays: str(form, "dueInDays") ?? "14",
    items: readItems(form),
    taxRate: str(form, "taxRate") ?? "0",
    notes: str(form, "notes"),
    emailClient: form.get("emailClient") === "on",
    maxOccurrences: str(form, "maxOccurrences"),
  };
}

export async function createRecurringScheduleAction(form: FormData) {
  const user = await requirePermission("invoices.write");
  const created = await createRecurringSchedule(user.id, readSchedule(form), todayISO());
  if (!created.ok) redirect(`/invoices/recurring?error=${created.error}`);

  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "invoices",
    action: "recurring-create",
    recordId: created.schedule.id,
    message: `Created recurring schedule “${created.schedule.name}” (${created.schedule.interval})`,
  });
  revalidate();
  redirect("/invoices/recurring?saved=created");
}

export async function toggleRecurringScheduleAction(form: FormData) {
  const user = await requirePermission("invoices.write");
  const scheduleId = String(form.get("id") ?? "");
  const schedule = await getRecurringSchedule(scheduleId);
  if (!schedule) redirect("/invoices/recurring?error=missing");

  const next = schedule.status === "active" ? "paused" : "active";
  await updateRecurringSchedule(scheduleId, { status: next });
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "invoices",
    action: "recurring-status",
    recordId: scheduleId,
    message: `Schedule “${schedule.name}” ${next === "active" ? "resumed" : "paused"}`,
  });
  revalidate();
  redirect(`/invoices/recurring?saved=${next === "active" ? "resumed" : "paused"}`);
}

export async function deleteRecurringScheduleAction(form: FormData) {
  const user = await requirePermission("invoices.write");
  const scheduleId = String(form.get("id") ?? "");
  const schedule = await getRecurringSchedule(scheduleId);
  await deleteRecurringSchedule(scheduleId);
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "invoices",
    action: "recurring-delete",
    recordId: scheduleId,
    message: `Deleted recurring schedule “${schedule?.name ?? scheduleId}”`,
  });
  revalidate();
  redirect("/invoices/recurring?saved=deleted");
}

/**
 * "Run now" — exactly what the daily cron does, for one schedule (or all).
 * Safe to press twice: each invoice advances the schedule's next date.
 */
export async function runRecurringNowAction(form: FormData) {
  const user = await requirePermission("invoices.write");
  const scheduleId = str(form, "id") ?? undefined;
  const result = await runRecurringJob({
    scheduleId,
    actorId: user.id,
    actorName: user.name,
    currency: user.currency,
  });

  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "invoices",
    action: "recurring-run",
    recordId: scheduleId ?? null,
    message: `Ran the recurring job: ${result.generated.length} invoice(s) generated${
      result.errors.length ? `, ${result.errors.length} error(s)` : ""
    }`,
  });
  revalidate();
  redirect(`/invoices/recurring?ran=${result.generated.length}`);
}
