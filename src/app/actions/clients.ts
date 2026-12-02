"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import {
  createClient,
  createNote,
  deleteClient,
  deleteNote,
  updateClient,
} from "@/lib/repo";
import type { ClientStatus } from "@/lib/types";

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

export async function createClientAction(form: FormData) {
  const user = await requireUser();
  const data = readClientForm(form);
  const client = await createClient(user.id, data);
  revalidate();
  redirect(`/clients/${client.id}`);
}

export async function updateClientAction(form: FormData) {
  const user = await requireUser();
  const clientId = String(form.get("id") ?? "");
  const data = readClientForm(form);
  await updateClient(user.id, clientId, data);
  revalidate();
  redirect(`/clients/${clientId}`);
}

export async function setClientStatusAction(form: FormData) {
  const user = await requireUser();
  const clientId = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "lead") as ClientStatus;
  await updateClient(user.id, clientId, {
    status: STATUSES.includes(status) ? status : "lead",
  });
  revalidate();
}

export async function deleteClientAction(form: FormData) {
  const user = await requireUser();
  await deleteClient(user.id, String(form.get("id") ?? ""));
  revalidate();
  redirect("/clients");
}

export async function addNoteAction(form: FormData) {
  const user = await requireUser();
  const clientId = String(form.get("clientId") ?? "");
  const body = String(form.get("body") ?? "").trim();
  if (body) await createNote(user.id, clientId, body);
  revalidate();
}

export async function deleteNoteAction(form: FormData) {
  const user = await requireUser();
  await deleteNote(user.id, String(form.get("id") ?? ""));
  revalidate();
}
