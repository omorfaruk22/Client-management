"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { runAutomations } from "@/lib/repo";
import {
  convertLead,
  createLead,
  deleteLead,
  logAudit,
  updateLead,
  LEAD_STATUSES,
} from "@/lib/repo";
import type { LeadStatus } from "@/lib/types";
import { toCents } from "@/lib/utils";

const revalidate = () => revalidatePath("/", "layout");

const str = (form: FormData, key: string) => {
  const value = String(form.get(key) ?? "").trim();
  return value.length ? value : null;
};

export async function createLeadAction(form: FormData) {
  const user = await requirePermission("leads.write");
  const name = str(form, "name");
  if (!name) redirect("/leads/new?error=name");

  const lead = await createLead(user.id, {
    name: name!,
    company: str(form, "company"),
    email: str(form, "email"),
    phone: str(form, "phone"),
    website: str(form, "website"),
    industry: str(form, "industry"),
    source: str(form, "source") ?? "manual",
    service: str(form, "service"),
    valueCents: toCents(form.get("value")),
    priority: (str(form, "priority") as "low" | "medium" | "high") ?? "medium",
    status: (str(form, "status") as LeadStatus) ?? "new",
    followUpDate: str(form, "followUpDate"),
    notes: str(form, "notes"),
    ownerId: str(form, "ownerId") ?? user.id,
  });

  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "leads",
    action: "create",
    recordId: lead.id,
    message: `Created lead “${lead.name}”`,
  });
  await runAutomations("lead.created", {
    recordId: lead.id,
    label: `Lead “${lead.name}” from ${lead.source}`,
    href: `/leads/${lead.id}`,
    amountCents: lead.valueCents,
    priority: lead.priority,
    status: lead.status,
    ownerId: lead.ownerId,
  });
  revalidate();
  redirect(`/leads/${lead.id}`);
}

export async function updateLeadAction(form: FormData) {
  const user = await requirePermission("leads.write");
  const leadId = String(form.get("id") ?? "");
  await updateLead(leadId, {
    name: str(form, "name") ?? undefined,
    company: form.has("company") ? str(form, "company") : undefined,
    email: form.has("email") ? str(form, "email") : undefined,
    phone: form.has("phone") ? str(form, "phone") : undefined,
    source: str(form, "source") ?? undefined,
    service: form.has("service") ? str(form, "service") : undefined,
    valueCents: form.has("value") ? toCents(form.get("value")) : undefined,
    priority:
      (str(form, "priority") as "low" | "medium" | "high" | null) ?? undefined,
    status: (str(form, "status") as LeadStatus | null) ?? undefined,
    followUpDate: form.has("followUpDate") ? str(form, "followUpDate") : undefined,
    notes: form.has("notes") ? str(form, "notes") : undefined,
    ownerId: form.has("ownerId") ? str(form, "ownerId") : undefined,
    lostReason: form.has("lostReason") ? str(form, "lostReason") : undefined,
  });
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "leads",
    action: "update",
    recordId: leadId,
    message: `Updated lead ${str(form, "name") ?? leadId}`,
  });
  revalidate();
  redirect(`/leads/${leadId}`);
}

export async function setLeadStatusAction(form: FormData) {
  const user = await requirePermission("leads.write");
  const leadId = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "new") as LeadStatus;
  await updateLead(leadId, {
    status: LEAD_STATUSES.includes(status) ? status : "new",
  });
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "leads",
    action: "status",
    recordId: leadId,
    message: `Lead moved to ${status}`,
  });
  revalidate();
}

export async function convertLeadAction(form: FormData) {
  const user = await requirePermission("leads.write");
  const leadId = String(form.get("id") ?? "");
  const result = await convertLead(user.id, leadId, {
    createDeal: form.get("createDeal") !== "off",
  });
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "leads",
    action: "convert",
    recordId: leadId,
    message: `Converted lead into a client${result?.deal ? " and deal" : ""}`,
  });
  revalidate();
  if (result?.client) redirect(`/clients/${result.client.id}`);
  redirect("/leads");
}

export async function deleteLeadAction(form: FormData) {
  const user = await requirePermission("leads.manage");
  const leadId = String(form.get("id") ?? "");
  await deleteLead(leadId);
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "leads",
    action: "delete",
    recordId: leadId,
    message: "Deleted a lead",
  });
  revalidate();
  redirect("/leads");
}
