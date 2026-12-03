"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import {
  convertQuotationToInvoice,
  createExpense,
  createProduct,
  createQuotation,
  deleteExpense,
  deletePayment,
  deleteProduct,
  deleteQuotation,
  getQuotation,
  logAudit,
  deliverWebhookEvent,
  notifyAdmins,
  recordPayment,
  runAutomations,
  setExpenseStatus,
  setQuotationStatus,
} from "@/lib/repo";
import type { ExpenseStatus, QuotationItem, QuotationStatus } from "@/lib/types";
import { toCents } from "@/lib/utils";
import { sendInvoiceMail } from "@/lib/invoice-mail";

const revalidate = () => revalidatePath("/", "layout");

const str = (form: FormData, key: string) => {
  const value = String(form.get(key) ?? "").trim();
  return value.length ? value : null;
};

function readQuotationItems(form: FormData): QuotationItem[] {
  const descriptions = form.getAll("itemDescription").map(String);
  const quantities = form.getAll("itemQuantity").map(String);
  const prices = form.getAll("itemPrice").map(String);
  return descriptions
    .map((description, index) => ({
      description: description.trim(),
      quantity: Number.parseFloat(quantities[index] ?? "1") || 1,
      unitPriceCents: toCents(prices[index] ?? "0"),
    }))
    .filter((item) => item.description.length > 0);
}

/* Products ------------------------------------------------------------ */

export async function createProductAction(form: FormData) {
  const user = await requirePermission("products.write");
  const name = str(form, "name");
  if (!name) redirect("/products?error=name");

  const product = await createProduct(user.id, {
    name: name!,
    sku: str(form, "sku"),
    description: str(form, "description"),
    unit: str(form, "unit") ?? "unit",
    unitPriceCents: toCents(form.get("price")),
    taxRate: Number.parseFloat(String(form.get("taxRate") ?? "0")) || 0,
    active: form.get("active") !== "off",
  });

  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "products",
    action: "create",
    recordId: product.id,
    message: `Added product “${product.name}”`,
  });
  revalidate();
  redirect("/products?saved=created");
}

export async function deleteProductAction(form: FormData) {
  const user = await requirePermission("products.manage");
  const productId = String(form.get("id") ?? "");
  await deleteProduct(productId);
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "products",
    action: "delete",
    recordId: productId,
    message: "Deleted a catalogue item",
  });
  revalidate();
  redirect("/products");
}

/* Payments ------------------------------------------------------------ */

export async function recordPaymentAction(form: FormData) {
  const user = await requirePermission("payments.write");
  const invoiceId = String(form.get("invoiceId") ?? "");
  const amountCents = toCents(form.get("amount"));
  if (!invoiceId || amountCents <= 0) redirect(`/invoices/${invoiceId}?error=amount`);

  const result = await recordPayment(user.id, {
    invoiceId,
    amountCents,
    kind: form.get("kind") === "refund" ? "refund" : "payment",
    method: str(form, "method") ?? "bank",
    reference: str(form, "reference"),
    paidAt: str(form, "paidAt"),
    notes: str(form, "notes"),
  });

  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "payments",
    action: result?.payment.kind === "refund" ? "refund" : "create",
    recordId: invoiceId,
    message:
      result?.payment.kind === "refund"
        ? `Refunded ${(amountCents / 100).toFixed(2)}`
        : `Recorded payment of ${(amountCents / 100).toFixed(2)}`,
  });
  if (result && result.payment.kind !== "refund") {
    await deliverWebhookEvent("payment.received", {
      invoiceId,
      invoiceNumber: result.state?.invoice?.number ?? null,
      amountCents,
      method: result.payment.method,
      balanceCents: result.state?.balanceCents ?? null,
    });
    if ((result.state?.balanceCents ?? 1) === 0) {
      await deliverWebhookEvent("invoice.paid", {
        invoiceId,
        invoiceNumber: result.state?.invoice?.number ?? null,
        totalCents: result.state?.totalCents ?? null,
      });
    }
    await notifyAdmins({
      kind: "payment",
      title: `Payment received: ${(amountCents / 100).toFixed(2)} ${user.currency}`,
      body: `Invoice ${result.state?.invoice?.number ?? invoiceId} — balance ${((result.state?.balanceCents ?? 0) / 100).toFixed(2)}`,
      href: `/invoices/${invoiceId}`,
    });
  }
  // Optional receipt email — a refund never sends a "thank you".
  if (form.get("emailReceipt") === "on" && result?.payment.kind !== "refund") {
    const sent = await sendInvoiceMail({
      userId: user.id,
      invoiceId,
      kind: "receipt",
      paymentId: result?.payment.id,
      currency: user.currency,
    });
    await logAudit({
      userId: user.id,
      userName: user.name,
      module: "invoices",
      action: "email",
      recordId: invoiceId,
      message: `Emailed payment receipt — ${sent.status}${
        sent.error ? ` (${sent.error.slice(0, 120)})` : ""
      }`,
    });
  }
  revalidate();
  redirect(`/invoices/${invoiceId}`);
}

export async function deletePaymentAction(form: FormData) {
  const user = await requirePermission("payments.manage");
  const paymentId = String(form.get("id") ?? "");
  const invoiceId = String(form.get("invoiceId") ?? "");
  await deletePayment(paymentId);
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "payments",
    action: "delete",
    recordId: paymentId,
    message: "Removed a payment entry",
  });
  revalidate();
  redirect(invoiceId ? `/invoices/${invoiceId}` : "/payments");
}

/* Quotations ---------------------------------------------------------- */

export async function createQuotationAction(form: FormData) {
  const user = await requirePermission("quotations.write");
  const clientId = str(form, "clientId");
  const title = str(form, "title");
  if (!clientId) redirect("/quotations/new?error=client");
  if (!title) redirect("/quotations/new?error=title");

  const quote = await createQuotation(user.id, {
    clientId: clientId!,
    title: title!,
    items: readQuotationItems(form),
    taxRate: Number.parseFloat(String(form.get("taxRate") ?? "0")) || 0,
    validUntil: str(form, "validUntil"),
    notes: str(form, "notes"),
    status: (str(form, "status") as QuotationStatus) ?? "draft",
  });

  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "quotations",
    action: "create",
    recordId: quote.id,
    message: `Created quotation ${quote.number}`,
  });
  revalidate();
  redirect(`/quotations/${quote.id}`);
}

export async function setQuotationStatusAction(form: FormData) {
  const user = await requirePermission("quotations.write");
  const quotationId = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "draft") as QuotationStatus;
  const allowed: QuotationStatus[] = ["draft", "sent", "accepted", "declined", "expired"];
  const quote = await setQuotationStatus(
    quotationId,
    allowed.includes(status) ? status : "draft",
  );
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "quotations",
    action: "status",
    recordId: quotationId,
    message: `Quotation ${quote?.number ?? quotationId} marked ${status}`,
  });
  if (quote && status === "accepted") {
    const totals = await getQuotation(quote.id);
    await runAutomations("quotation.accepted", {
      recordId: quote.id,
      label: `Quotation ${quote.number} accepted`,
      href: `/quotations/${quote.id}`,
      amountCents: totals?.totalCents ?? 0,
      status,
      ownerId: user.id,
    });
    await deliverWebhookEvent("quotation.accepted", {
      id: quote.id,
      number: quote.number,
      totalCents: totals?.totalCents ?? null,
      clientId: quote.clientId,
    });
  }
  revalidate();
}

export async function convertQuotationAction(form: FormData) {
  const user = await requirePermission("quotations.write");
  const quotationId = String(form.get("id") ?? "");
  const result = await convertQuotationToInvoice(user.id, quotationId);
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "quotations",
    action: "convert",
    recordId: quotationId,
    message: `Converted quotation into invoice ${result?.invoice?.number ?? ""}`.trim(),
  });
  revalidate();
  if (result?.invoice) redirect(`/invoices/${result.invoice.id}`);
  redirect("/quotations");
}

export async function deleteQuotationAction(form: FormData) {
  const user = await requirePermission("quotations.manage");
  const quotationId = String(form.get("id") ?? "");
  await deleteQuotation(quotationId);
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "quotations",
    action: "delete",
    recordId: quotationId,
    message: "Deleted a quotation",
  });
  revalidate();
  redirect("/quotations");
}

/* Expenses ------------------------------------------------------------ */

export async function createExpenseAction(form: FormData) {
  const user = await requirePermission("expenses.write");
  const description = str(form, "description");
  const amountCents = toCents(form.get("amount"));
  if (!description || amountCents <= 0) redirect("/expenses?error=invalid");

  const expense = await createExpense(user.id, {
    category: str(form, "category") ?? "Other",
    vendor: str(form, "vendor"),
    description: description!,
    amountCents,
    spentAt: str(form, "spentAt"),
    notes: str(form, "notes"),
  });

  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "expenses",
    action: "create",
    recordId: expense.id,
    message: `Logged expense “${expense.description}”`,
  });
  revalidate();
  redirect("/expenses?saved=created");
}

export async function setExpenseStatusAction(form: FormData) {
  const user = await requirePermission("expenses.manage");
  const expenseId = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "pending") as ExpenseStatus;
  const expense = await setExpenseStatus(
    user.id,
    expenseId,
    ["approved", "rejected"].includes(status) ? status : "pending",
  );
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "expenses",
    action: status === "approved" ? "approve" : "reject",
    recordId: expenseId,
    message: `${status === "approved" ? "Approved" : "Rejected"} expense “${expense?.description ?? ""}”`,
  });
  revalidate();
}

export async function deleteExpenseAction(form: FormData) {
  const user = await requirePermission("expenses.manage");
  const expenseId = String(form.get("id") ?? "");
  await deleteExpense(expenseId);
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "expenses",
    action: "delete",
    recordId: expenseId,
    message: "Deleted an expense",
  });
  revalidate();
  redirect("/expenses");
}
