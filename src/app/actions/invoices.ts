"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import {
  createInvoice,
  deleteInvoice,
  setInvoiceStatus,
  updateInvoice,
} from "@/lib/repo";
import type { InvoiceItem, InvoiceStatus } from "@/lib/types";
import { toCents } from "@/lib/utils";

const revalidate = () => {
  revalidatePath("/", "layout");
};

const str = (form: FormData, key: string) => {
  const value = String(form.get(key) ?? "").trim();
  return value.length ? value : null;
};

const STATUSES: InvoiceStatus[] = ["draft", "sent", "paid", "overdue", "void"];

function readItems(form: FormData): InvoiceItem[] {
  const descriptions = form.getAll("itemDescription").map(String);
  const quantities = form.getAll("itemQuantity").map(String);
  const prices = form.getAll("itemPrice");

  return descriptions
    .map((description, index) => ({
      id: `${Date.now()}-${index}`,
      invoiceId: "",
      description: description.trim(),
      quantity: Number.parseFloat(quantities[index] ?? "1") || 1,
      unitPriceCents: toCents(prices[index] as FormDataEntryValue | null),
      sortOrder: index,
    }))
    .filter((item) => item.description.length > 0);
}

export async function createInvoiceAction(form: FormData) {
  const user = await requireUser();
  const clientId = String(form.get("clientId") ?? "");
  if (!clientId) redirect("/invoices/new?error=client");

  const status = String(form.get("status") ?? "draft") as InvoiceStatus;
  const items = readItems(form);
  const invoice = await createInvoice(user.id, {
    clientId,
    projectId: str(form, "projectId"),
    number: str(form, "number") ?? "INV-0001",
    issueDate: str(form, "issueDate") ?? new Date().toISOString().slice(0, 10),
    dueDate: str(form, "dueDate") ?? new Date().toISOString().slice(0, 10),
    taxRate: Number.parseFloat(String(form.get("taxRate") ?? "0")) || 0,
    notes: str(form, "notes"),
    status: STATUSES.includes(status) ? status : "draft",
    items: items.length
      ? items
      : [{ description: "Services", quantity: 1, unitPriceCents: 0 }],
  });
  revalidate();
  redirect(`/invoices/${invoice.id}`);
}

export async function updateInvoiceAction(form: FormData) {
  const user = await requireUser();
  const invoiceId = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "draft") as InvoiceStatus;
  const items = readItems(form);

  await updateInvoice(user.id, invoiceId, {
    clientId: String(form.get("clientId") ?? ""),
    projectId: str(form, "projectId"),
    number: str(form, "number") ?? "INV-0001",
    issueDate: str(form, "issueDate") ?? new Date().toISOString().slice(0, 10),
    dueDate: str(form, "dueDate") ?? new Date().toISOString().slice(0, 10),
    taxRate: Number.parseFloat(String(form.get("taxRate") ?? "0")) || 0,
    notes: str(form, "notes"),
    status: STATUSES.includes(status) ? status : "draft",
    items: items.map((item) => ({ ...item, invoiceId })),
  });
  revalidate();
  redirect(`/invoices/${invoiceId}`);
}

export async function setInvoiceStatusAction(form: FormData) {
  const user = await requireUser();
  const invoiceId = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "draft") as InvoiceStatus;
  await setInvoiceStatus(
    user.id,
    invoiceId,
    STATUSES.includes(status) ? status : "draft",
  );
  revalidate();
}

export async function deleteInvoiceAction(form: FormData) {
  const user = await requireUser();
  await deleteInvoice(user.id, String(form.get("id") ?? ""));
  revalidate();
  redirect("/invoices");
}
