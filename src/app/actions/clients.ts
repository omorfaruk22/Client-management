"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { deliverWebhookEvent } from "@/lib/repo";
import { logAudit } from "@/lib/repo";
import {
  createClient,
  createNote,
  deleteClient,
  deleteNote,
  updateClient,
} from "@/lib/repo";
import type { ClientStatus } from "@/lib/types";
import { mergeCustomValues, readCustomValues } from "@/lib/custom-fields";
import { listCustomFields } from "@/lib/repo";

const revalidate = () => {
  revalidatePath("/", "layout");
};

const str = (form: FormData, key: string) => {
  const value = String(form.get(key) ?? "").trim();
  return value.length ? value : null;
};

const STATUSES: ClientStatus[] = ["lead", "active", "inactive", "archived"];

function readClientForm(form: FormData) {
  const status = String(form.get("status") ?? "lead") as ClientStatus;
  return {
    name: str(form, "name") ?? "Untitled client",
    company: str(form, "company"),
    email: str(form, "email"),
    phone: str(form, "phone"),
    website: str(form, "website"),
    address: str(form, "address"),
    status: STATUSES.includes(status) ? status : ("lead" as ClientStatus),
    tags: (str(form, "tags") ?? "")
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean)
      .join(","),
    notes: str(form, "notes"),
  };
}

/**
 * Reads the answers for the workspace's client custom fields. Returns the values
 * to persist, or the labels that failed validation so the caller can bounce the
 * user back to the form instead of silently dropping their input.
 */
async function readClientCustom(form: FormData) {
  const defs = await listCustomFields("client");
  const { values, errors } = readCustomValues(defs, form);
  return { values: mergeCustomValues(defs, values), errors };
}

export async function createClientAction(form: FormData) {
  const user = await requirePermission("clients.write");
  const data = readClientForm(form);
  const custom = await readClientCustom(form);
  if (custom.errors.length > 0) {
    redirect(`/clients/new?error=custom&fields=${encodeURIComponent(custom.errors.join(","))}`);
  }
  const client = await createClient(user.id, { ...data, custom: custom.values });
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "clients",
    action: "create",
    recordId: client.id,
    message: `Created client “${client.name}”`,
  });
  await deliverWebhookEvent("client.created", {
    id: client.id,
    name: client.name,
    company: client.company,
    email: client.email,
    status: client.status,
  });
  revalidate();
  redirect(`/clients/${client.id}`);
}

export async function updateClientAction(form: FormData) {
  const user = await requirePermission("clients.write");
  const clientId = String(form.get("id") ?? "");
  const data = readClientForm(form);
  const custom = await readClientCustom(form);
  if (custom.errors.length > 0) {
    redirect(
      `/clients/${clientId}/edit?error=custom&fields=${encodeURIComponent(custom.errors.join(","))}`,
    );
  }
  await updateClient(user.id, clientId, { ...data, custom: custom.values });
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "clients",
    action: "update",
    recordId: clientId,
    message: `Updated client “${data.name}”`,
  });
  revalidate();
  redirect(`/clients/${clientId}`);
}

export async function setClientStatusAction(form: FormData) {
  const user = await requirePermission("clients.write");
  const clientId = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "lead") as ClientStatus;
  await updateClient(user.id, clientId, {
    status: STATUSES.includes(status) ? status : "lead",
  });
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "clients",
    action: "status",
    recordId: clientId,
    message: `Client moved to ${status}`,
  });
  revalidate();
}

export async function deleteClientAction(form: FormData) {
  const user = await requirePermission("clients.write");
  const clientId = String(form.get("id") ?? "");
  await deleteClient(user.id, clientId);
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "clients",
    action: "delete",
    recordId: clientId,
    message: "Deleted a client",
  });
  revalidate();
  redirect("/clients");
}

export async function addNoteAction(form: FormData) {
  const user = await requirePermission("clients.write");
  const clientId = String(form.get("clientId") ?? "");
  const body = String(form.get("body") ?? "").trim();
  if (body) await createNote(user.id, clientId, body);
  revalidate();
}

export async function deleteNoteAction(form: FormData) {
  const user = await requirePermission("clients.write");
  await deleteNote(user.id, String(form.get("id") ?? ""));
  revalidate();
}
