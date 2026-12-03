/**
 * Turns invoices into email.
 *
 * The templates in `src/lib/email.ts` were always rendered through the outbox;
 * this module is the missing link that decides *what* to send and to whom:
 *
 *   invoice   the invoice is ready — total, balance, due date, link
 *   reminder  a polite nudge for a balance that is past due
 *   receipt   a thank-you after a payment was recorded
 *
 * Every attempt is written to the `emails` outbox first, so a missing provider
 * or a rejected App Password shows up at `/integrations` instead of vanishing.
 */

import { invoiceEmail, reminderEmail, receiptEmail, sendEmail } from "./email";
import { getClient, getInvoice, getUserById, listPayments, updateInvoice } from "./repo";
import type { EmailMessage } from "./types";

export type InvoiceMailKind = "invoice" | "reminder" | "receipt";

export type InvoiceMailResult = {
  status: EmailMessage["status"];
  messageId: string;
  to: string;
  error: string | null;
};

/** Absolute base URL for links inside emails. */
export function appBaseUrl(): string {
  const raw =
    process.env.APP_URL ??
    process.env.NEXT_PUBLIC_APP_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "http://localhost:3000");
  return raw.replace(/\/+$/, "");
}

export function invoiceLink(invoiceId: string): string {
  return `${appBaseUrl()}/invoices/${invoiceId}`;
}

/**
 * Emails one invoice to the client's address.
 *
 * Returns `status: "queued"` with an explicit error when the client has no
 * address or no provider is configured — never a fake success.
 */
export async function sendInvoiceMail(input: {
  userId: string;
  invoiceId: string;
  kind?: InvoiceMailKind;
  paymentId?: string;
  currency?: string;
}): Promise<InvoiceMailResult> {
  const kind = input.kind ?? "invoice";
  const invoice = await getInvoice(input.userId, input.invoiceId);
  if (!invoice) {
    return { status: "failed", messageId: "", to: "", error: "Invoice not found." };
  }

  const client = await getClient(input.userId, invoice.clientId);
  const to = client?.email?.trim() ?? "";
  if (!to) {
    return {
      status: "failed",
      messageId: "",
      to: "",
      error: `No email address on file for ${client?.name ?? "this client"}.`,
    };
  }

  const owner = await getUserById(input.userId).catch(() => null);
  const currency = input.currency ?? owner?.currency ?? "BDT";
  const link = invoiceLink(invoice.id);
  const clientName = client?.name ?? invoice.clientName ?? "there";

  let rendered: { subject: string; html: string; text: string };
  if (kind === "reminder") {
    rendered = reminderEmail({
      number: invoice.number,
      clientName,
      balanceCents: invoice.balanceCents,
      dueDate: invoice.dueDate,
      link,
      currency,
    });
  } else if (kind === "receipt") {
    const payments = input.paymentId
      ? await listPayments({ invoiceId: invoice.id })
      : [];
    const payment = payments.find((row) => row.id === input.paymentId) ?? null;
    rendered = receiptEmail({
      number: invoice.number,
      clientName,
      amountCents: payment?.amountCents ?? Math.max(0, invoice.paidCents),
      balanceCents: invoice.balanceCents,
      method: payment?.method ?? "payment",
      link,
      currency,
    });
  } else {
    rendered = invoiceEmail({
      number: invoice.number,
      clientName,
      totalCents: invoice.totalCents,
      balanceCents: invoice.balanceCents,
      dueDate: invoice.dueDate,
      link,
      currency,
    });
  }

  const message = await sendEmail({
    userId: input.userId,
    to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    kind: kind === "receipt" ? "receipt" : kind === "reminder" ? "reminder" : "invoice",
    entityType: "invoice",
    entityId: invoice.id,
    entityLabel: `Invoice ${invoice.number}`,
  });

  // Sending an invoice is the moment it becomes "sent" for the client — but a
  // queued/failed attempt must not silently move money-related state.
  if (kind === "invoice" && message.status === "sent" && invoice.status === "draft") {
    await updateInvoice(input.userId, invoice.id, { status: "sent" });
  }

  return { status: message.status, messageId: message.id, to, error: message.error };
}
