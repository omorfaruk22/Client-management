"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { getInvoice, logAudit, nextInvoiceNumber, runAutomations } from "@/lib/repo";
import { deliverWebhookEvent } from "@/lib/repo";
import {
  createInvoice,
  deleteInvoice,
  listCustomFields,
  setInvoiceStatus,
  updateInvoice,
} from "@/lib/repo";
import { mergeCustomValues, readCustomValues } from "@/lib/custom-fields";
import { sendInvoiceMail, type InvoiceMailKind } from "@/lib/invoice-mail";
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

async function readInvoiceCustom(form: FormData) {
  const defs = await listCustomFields("invoice");
  const { values, errors } = readCustomValues(defs, form);
  return { values: mergeCustomValues(defs, values), errors };
}

export async function createInvoiceAction(form: FormData) {
  const user = await requirePermission("invoices.write");
  const clientId = String(form.get("clientId") ?? "");
  if (!clientId) redirect("/invoices/new?error=client");

  const status = String(form.get("status") ?? "draft") as InvoiceStatus;
  const items = readItems(form);
  const custom = await readInvoiceCustom(form);
  if (custom.errors.length > 0) {
    redirect(
      `/invoices/new?error=custom&fields=${encodeURIComponent(custom.errors.join(","))}`,
    );
  }
  const invoice = await createInvoice(user.id, {
    clientId,
    projectId: str(form, "projectId"),
    number: str(form, "number") ?? "INV-0001",
    issueDate: str(form, "issueDate") ?? new Date().toISOString().slice(0, 10),
    dueDate: str(form, "dueDate") ?? new Date().toISOString().slice(0, 10),
    taxRate: Number.parseFloat(String(form.get("taxRate") ?? "0")) || 0,
    notes: str(form, "notes"),
    status: STATUSES.includes(status) ? status : "draft",
    custom: custom.values,
    items: items.length
      ? items
      : [{ description: "Services", quantity: 1, unitPriceCents: 0 }],
  });
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "invoices",
    action: "create",
    recordId: invoice.id,
    message: `Created invoice ${invoice.number}`,
  });
  const totals = await getInvoice(user.id, invoice.id);
  await runAutomations("invoice.created", {
    recordId: invoice.id,
    label: `Invoice ${invoice.number} · ${((totals?.totalCents ?? 0) / 100).toFixed(2)} ${user.currency}`,
    href: `/invoices/${invoice.id}`,
    amountCents: totals?.totalCents ?? 0,
    status: invoice.status,
    ownerId: user.id,
  });
  await deliverWebhookEvent("invoice.created", {
    id: invoice.id,
    number: invoice.number,
    clientId: invoice.clientId,
    totalCents: totals?.totalCents ?? null,
    dueDate: invoice.dueDate,
    status: invoice.status,
  });
  revalidate();
  redirect(`/invoices/${invoice.id}`);
}

export async function updateInvoiceAction(form: FormData) {
  const user = await requirePermission("invoices.write");
  const invoiceId = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "draft") as InvoiceStatus;
  const items = readItems(form);
  const custom = await readInvoiceCustom(form);
  if (custom.errors.length > 0) {
    redirect(
      `/invoices/${invoiceId}/edit?error=custom&fields=${encodeURIComponent(custom.errors.join(","))}`,
    );
  }

  await updateInvoice(user.id, invoiceId, {
    clientId: String(form.get("clientId") ?? ""),
    projectId: str(form, "projectId"),
    number: str(form, "number") ?? "INV-0001",
    issueDate: str(form, "issueDate") ?? new Date().toISOString().slice(0, 10),
    dueDate: str(form, "dueDate") ?? new Date().toISOString().slice(0, 10),
    taxRate: Number.parseFloat(String(form.get("taxRate") ?? "0")) || 0,
    notes: str(form, "notes"),
    status: STATUSES.includes(status) ? status : "draft",
    custom: custom.values,
    items: items.map((item) => ({ ...item, invoiceId })),
  });
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "invoices",
    action: "update",
    recordId: invoiceId,
    message: `Updated invoice ${str(form, "number") ?? invoiceId}`,
  });
  revalidate();
  redirect(`/invoices/${invoiceId}`);
}

/**
 * Emails an invoice (or a reminder / receipt) to the client and reports exactly
 * what happened — a missing address or provider is surfaced, not swallowed.
 */
export async function emailInvoiceAction(form: FormData) {
  const user = await requirePermission("invoices.write");
  const invoiceId = String(form.get("id") ?? "");
  const requested = String(form.get("kind") ?? "invoice");
  const kind: InvoiceMailKind =
    requested === "reminder" || requested === "receipt" ? requested : "invoice";

  const result = await sendInvoiceMail({
    userId: user.id,
    invoiceId,
    kind,
    paymentId: String(form.get("paymentId") ?? "") || undefined,
    currency: user.currency,
  });

  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "invoices",
    action: "email",
    recordId: invoiceId,
    message: `Emailed ${kind} for invoice — ${result.status}${
      result.error ? ` (${result.error.slice(0, 120)})` : ""
    }`,
  });
  revalidate();
  const flag = result.error ? "mail-failed" : `mail-${result.status}`;
  redirect(`/invoices/${invoiceId}?mail=${flag}`);
}

export async function setInvoiceStatusAction(form: FormData) {
  const user = await requirePermission("invoices.write");
  const invoiceId = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "draft") as InvoiceStatus;
  await setInvoiceStatus(
    user.id,
    invoiceId,
    STATUSES.includes(status) ? status : "draft",
  );
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "invoices",
    action: "status",
    recordId: invoiceId,
    message: `Invoice marked ${status}`,
  });
  revalidate();
}

export async function deleteInvoiceAction(form: FormData) {
  const user = await requirePermission("invoices.write");
  const invoiceId = String(form.get("id") ?? "");
  await deleteInvoice(user.id, invoiceId);
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "invoices",
    action: "delete",
    recordId: invoiceId,
    message: "Deleted an invoice",
  });
  revalidate();
  redirect("/invoices");
}

/** Repeats an invoice as a fresh draft with a new number — the usual monthly retainer move. */
export async function duplicateInvoiceAction(form: FormData) {
  const user = await requirePermission("invoices.write");
  const invoiceId = String(form.get("id") ?? "");
  const source = await getInvoice(user.id, invoiceId);
  if (!source) redirect("/invoices");

  const today = new Date().toISOString().slice(0, 10);
  const due = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);

  const invoice = await createInvoice(user.id, {
    clientId: source.clientId,
    projectId: source.projectId,
    number: await nextInvoiceNumber(user.id),
    issueDate: today,
    dueDate: due,
    taxRate: source.taxRate,
    notes: source.notes,
    status: "draft",
    custom: source.custom ?? {},
    items: (source.items ?? []).map((item) => ({
      description: item.description,
      quantity: item.quantity,
      unitPriceCents: item.unitPriceCents,
    })),
  });

  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "invoices",
    action: "duplicate",
    recordId: invoice.id,
    message: `Repeated invoice ${source.number} as ${invoice.number}`,
  });
  const repeated = await getInvoice(user.id, invoice.id);
  await runAutomations("invoice.created", {
    recordId: invoice.id,
    label: `Invoice ${invoice.number} (repeat of ${source.number})`,
    href: `/invoices/${invoice.id}`,
    amountCents: repeated?.totalCents ?? 0,
    status: invoice.status,
    ownerId: user.id,
  });
  await deliverWebhookEvent("invoice.created", {
    id: invoice.id,
    number: invoice.number,
    clientId: invoice.clientId,
    totalCents: repeated?.totalCents ?? null,
    dueDate: invoice.dueDate,
    status: invoice.status,
  });
  revalidate();
  redirect(`/invoices/${invoice.id}`);
}
