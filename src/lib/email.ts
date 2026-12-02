import {
  createEmailMessage,
  listEmailMessages,
  updateEmailMessage,
} from "./repo";
import type { EmailMessage } from "./types";

/**
 * Email is delivered through Resend over HTTPS when RESEND_API_KEY is set.
 * Without a key every message is still rendered and stored in the outbox as
 * `queued`, so nothing silently disappears and an admin can see exactly what
 * would have been sent.
 */

export const emailProviderName = () => (process.env.RESEND_API_KEY ? "resend" : null);

const escape = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const money = (cents: number, currency = "BDT") =>
  `${currency === "BDT" ? "BDT " : `${currency} `}${(cents / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export function layoutEmail(options: {
  heading: string;
  intro: string;
  rows?: Array<[string, string]>;
  cta?: { label: string; href: string };
  footer?: string;
}) {
  const rows = (options.rows ?? [])
    .map(
      ([label, value]) =>
        `<tr><td style="padding:6px 0;color:#64748b;font-size:13px">${escape(label)}</td>
         <td style="padding:6px 0;color:#0f172a;font-size:13px;text-align:right;font-weight:600">${escape(value)}</td></tr>`,
    )
    .join("");

  const cta = options.cta
    ? `<a href="${escape(options.cta.href)}" style="display:inline-block;margin-top:18px;background:#0f766e;color:#fff;padding:10px 16px;border-radius:10px;text-decoration:none;font-size:14px;font-weight:600">${escape(options.cta.label)}</a>`
    : "";

  return `<!doctype html><html><body style="margin:0;background:#f1f5f9;padding:24px;font-family:ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif">
  <div style="max-width:520px;margin:0 auto;background:#fff;border-radius:16px;padding:28px;border:1px solid #e2e8f0">
    <p style="margin:0 0 18px;font-size:13px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#0f766e">ClientDesk</p>
    <h1 style="margin:0 0 8px;font-size:20px;color:#0f172a">${escape(options.heading)}</h1>
    <p style="margin:0;font-size:14px;line-height:1.6;color:#475569">${escape(options.intro)}</p>
    ${rows ? `<table style="width:100%;margin-top:18px;border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0">${rows}</table>` : ""}
    ${cta}
    <p style="margin:22px 0 0;font-size:11px;color:#94a3b8">${escape(
      options.footer ?? "You are receiving this because your studio uses ClientDesk.",
    )}</p>
  </div>
</body></html>`;
}

export function invoiceEmail(input: {
  number: string;
  clientName: string;
  totalCents: number;
  balanceCents: number;
  dueDate: string;
  link: string;
  currency?: string;
}) {
  return {
    subject: `Invoice ${input.number} from ClientDesk`,
    html: layoutEmail({
      heading: `Invoice ${input.number}`,
      intro: `Hello ${input.clientName}, your invoice is ready. The balance below reflects every payment we have received so far.`,
      rows: [
        ["Total", money(input.totalCents, input.currency)],
        ["Balance due", money(input.balanceCents, input.currency)],
        ["Due date", input.dueDate],
      ],
      cta: { label: "View invoice", href: input.link },
    }),
    text: `Invoice ${input.number}: total ${money(input.totalCents, input.currency)}, balance ${money(
      input.balanceCents,
      input.currency,
    )}, due ${input.dueDate}. ${input.link}`,
  };
}

export function receiptEmail(input: {
  number: string;
  clientName: string;
  amountCents: number;
  balanceCents: number;
  method: string;
  link: string;
  currency?: string;
}) {
  return {
    subject: `Payment received for ${input.number}`,
    html: layoutEmail({
      heading: "Payment received, thank you",
      intro: `Hello ${input.clientName}, we have recorded your payment against invoice ${input.number}.`,
      rows: [
        ["Amount", money(input.amountCents, input.currency)],
        ["Method", input.method],
        ["Remaining balance", money(input.balanceCents, input.currency)],
      ],
      cta: { label: "Open invoice", href: input.link },
    }),
    text: `Payment of ${money(input.amountCents, input.currency)} received for ${input.number} via ${
      input.method
    }. Remaining balance ${money(input.balanceCents, input.currency)}.`,
  };
}

export function reminderEmail(input: {
  number: string;
  clientName: string;
  balanceCents: number;
  dueDate: string;
  link: string;
  currency?: string;
}) {
  return {
    subject: `Reminder: invoice ${input.number} is overdue`,
    html: layoutEmail({
      heading: "A small reminder",
      intro: `Hello ${input.clientName}, invoice ${input.number} was due on ${input.dueDate} and still shows an open balance.`,
      rows: [["Outstanding", money(input.balanceCents, input.currency)]],
      cta: { label: "View invoice", href: input.link },
    }),
    text: `Invoice ${input.number} was due ${input.dueDate}. Outstanding: ${money(
      input.balanceCents,
      input.currency,
    )}. ${input.link}`,
  };
}

export function resetEmail(link: string) {
  return {
    subject: "Reset your ClientDesk password",
    html: layoutEmail({
      heading: "Reset your password",
      intro: "Use the button below to choose a new password. The link expires in one hour and can only be used once.",
      cta: { label: "Choose a new password", href: link },
      footer: "If you did not ask for this, you can ignore the email — nothing changes.",
    }),
    text: `Reset your ClientDesk password: ${link} (valid for one hour).`,
  };
}

export type EmailInput = {
  userId: string;
  to: string;
  subject: string;
  html: string;
  text: string | null;
  kind: EmailMessage["kind"];
  entityType?: string | null;
  entityId?: string | null;
  entityLabel?: string | null;
};

async function deliver(message: EmailMessage): Promise<EmailMessage> {
  const provider = emailProviderName();
  if (!provider) {
    return (
      (await updateEmailMessage(message.id, {
        provider: null,
        error: "No email provider configured — set RESEND_API_KEY to deliver queued mail.",
      })) ?? message
    );
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM ?? "ClientDesk <onboarding@resend.dev>",
        to: [message.to],
        subject: message.subject,
        html: message.html,
        text: message.text ?? undefined,
      }),
    });

    if (!response.ok) {
      const detail = (await response.text()).slice(0, 300);
      return (
        (await updateEmailMessage(message.id, {
          status: "failed",
          provider,
          error: `HTTP ${response.status}: ${detail}`,
        })) ?? message
      );
    }

    return (
      (await updateEmailMessage(message.id, {
        status: "sent",
        provider,
        error: null,
        sentAt: new Date().toISOString(),
      })) ?? message
    );
  } catch (error) {
    return (
      (await updateEmailMessage(message.id, {
        status: "failed",
        provider,
        error: error instanceof Error ? error.message : String(error),
      })) ?? message
    );
  }
}

/** Renders nothing itself — callers pass subject/html from the templates above. */
export async function sendEmail(input: EmailInput): Promise<EmailMessage> {
  const message = await createEmailMessage(input);
  return deliver(message);
}

export async function retryEmail(emailId: string) {
  const rows = await listEmailMessages({ limit: 500 });
  const message = rows.find((row) => row.id === emailId);
  if (!message) return null;
  return deliver({ ...message, status: "queued", error: null });
}
