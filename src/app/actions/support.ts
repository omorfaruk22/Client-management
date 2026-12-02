"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { deliverWebhookEvent, runAutomations } from "@/lib/repo";
import {
  createContact,
  createTicket,
  deleteContact,
  deleteTicket,
  logAudit,
  updateTicket,
} from "@/lib/repo";
import type { Priority, TicketStatus } from "@/lib/types";

const revalidate = () => revalidatePath("/", "layout");

const str = (form: FormData, key: string) => {
  const value = String(form.get(key) ?? "").trim();
  return value.length ? value : null;
};

export async function createTicketAction(form: FormData) {
  const user = await requirePermission("support.write");
  const clientId = str(form, "clientId");
  const subject = str(form, "subject");
  if (!clientId) redirect("/support/new?error=client");
  if (!subject) redirect("/support/new?error=subject");

  const ticket = await createTicket(user.id, {
    clientId: clientId!,
    subject: subject!,
    description: str(form, "description"),
    priority: (str(form, "priority") as Priority) ?? "medium",
    channel: str(form, "channel") ?? "portal",
    assigneeId: str(form, "assigneeId"),
  });

  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "support",
    action: "create",
    recordId: ticket.id,
    message: `Opened ticket “${ticket.subject}”`,
  });
  await runAutomations("ticket.created", {
    recordId: ticket.id,
    label: `Ticket “${ticket.subject}” · ${ticket.priority} priority`,
    href: `/support/${ticket.id}`,
    priority: ticket.priority,
    status: ticket.status,
    ownerId: ticket.assigneeId ?? user.id,
  });
  await deliverWebhookEvent("ticket.created", {
    id: ticket.id,
    subject: ticket.subject,
    priority: ticket.priority,
    status: ticket.status,
    clientId: ticket.clientId,
    slaDueAt: ticket.slaDueAt,
  });
  revalidate();
  redirect(`/support/${ticket.id}`);
}

export async function updateTicketAction(form: FormData) {
  const user = await requirePermission("support.write");
  const ticketId = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "") as TicketStatus;
  const allowed: TicketStatus[] = ["open", "in_progress", "waiting", "resolved", "closed"];

  await updateTicket(ticketId, {
    status: allowed.includes(status) ? status : undefined,
    priority: (str(form, "priority") as Priority) ?? undefined,
    assigneeId: form.has("assigneeId") ? str(form, "assigneeId") : undefined,
    description: form.has("description") ? str(form, "description") : undefined,
  });

  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "support",
    action: "update",
    recordId: ticketId,
    message: status ? `Ticket moved to ${status.replace("_", " ")}` : "Ticket updated",
  });
  revalidate();
  redirect(`/support/${ticketId}`);
}

export async function deleteTicketAction(form: FormData) {
  const user = await requirePermission("support.manage");
  const ticketId = String(form.get("id") ?? "");
  await deleteTicket(ticketId);
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "support",
    action: "delete",
    recordId: ticketId,
    message: "Deleted a ticket",
  });
  revalidate();
  redirect("/support");
}

export async function createContactAction(form: FormData) {
  const user = await requirePermission("clients.write");
  const clientId = String(form.get("clientId") ?? "");
  const name = str(form, "name");
  if (!clientId || !name) redirect(`/clients/${clientId}`);

  const contact = await createContact(user.id, {
    clientId,
    name: name!,
    title: str(form, "title"),
    email: str(form, "email"),
    phone: str(form, "phone"),
    isPrimary: form.get("isPrimary") === "on",
    notes: str(form, "notes"),
  });

  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "clients",
    action: "contact",
    recordId: clientId,
    message: `Added contact ${contact.name}`,
  });
  revalidate();
  redirect(`/clients/${clientId}?tab=contacts`);
}

export async function deleteContactAction(form: FormData) {
  const user = await requirePermission("clients.write");
  const contactId = String(form.get("id") ?? "");
  const clientId = String(form.get("clientId") ?? "");
  await deleteContact(contactId);
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "clients",
    action: "contact_delete",
    recordId: clientId,
    message: "Removed a contact",
  });
  revalidate();
  redirect(`/clients/${clientId}?tab=contacts`);
}
