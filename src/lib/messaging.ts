/**
 * Multi-channel outbound messaging: email, SMS and WhatsApp.
 *
 * Every message is written to the `messages` collection *first*, then the
 * provider is called. If a channel has no credentials the message simply stays
 * `queued` — the same honesty rule the email outbox already follows, so an
 * operator can always see exactly what would have gone out.
 *
 * Providers (all optional, all plain HTTPS — no SDKs):
 *   email     RESEND_API_KEY (+ EMAIL_FROM)
 *   sms       SMS_GATEWAY_URL + SMS_GATEWAY_TOKEN   (generic JSON gateway)
 *   whatsapp  WHATSAPP_TOKEN + WHATSAPP_PHONE_NUMBER_ID (Meta Graph API)
 */

import { createChannelMessage, updateChannelMessage } from "./repo";
import { emailProvider, missingProviderMessage, sendViaProvider } from "./email-transport";
import type {
  CampaignAudience,
  Channel,
  ChannelMessage,
  Client,
  Lead,
} from "./types";

export interface ChannelDefinition {
  key: Channel;
  label: string;
  /** Env vars that must all be set before delivery is attempted. */
  env: string[];
  /** Alternative credential sets — any one complete group is enough. */
  anyOf?: string[][];
  provider: string;
  hint: string;
}

export const CHANNELS: ChannelDefinition[] = [
  {
    key: "email",
    label: "Email",
    env: [],
    anyOf: [["RESEND_API_KEY"], ["GMAIL_USER", "GMAIL_APP_PASSWORD"]],
    provider: "resend | gmail-smtp",
    hint: "Set RESEND_API_KEY, or GMAIL_USER + GMAIL_APP_PASSWORD (and EMAIL_FROM), to deliver.",
  },
  {
    key: "sms",
    label: "SMS",
    env: ["SMS_GATEWAY_URL", "SMS_GATEWAY_TOKEN"],
    provider: "sms-gateway",
    hint: "Set SMS_GATEWAY_URL + SMS_GATEWAY_TOKEN to deliver.",
  },
  {
    key: "whatsapp",
    label: "WhatsApp",
    env: ["WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID"],
    provider: "whatsapp-cloud",
    hint: "Set WHATSAPP_TOKEN + WHATSAPP_PHONE_NUMBER_ID (Meta Cloud API) to deliver.",
  },
];

export function channelDefinition(channel: Channel) {
  return CHANNELS.find((item) => item.key === channel) ?? CHANNELS[0];
}

/**
 * A channel is "configured" only when it can really deliver: email accepts
 * either Resend or Gmail SMTP, the other two need all of their env vars.
 */
export function channelConfigured(channel: Channel): boolean {
  const definition = channelDefinition(channel);
  const has = (key: string) => Boolean(process.env[key]?.trim());
  const required = definition.env.every(has);
  const alternative =
    !definition.anyOf || definition.anyOf.some((group) => group.every(has));
  return required && alternative;
}

export function channelStatus() {
  return CHANNELS.map((definition) => ({
    ...definition,
    configured: channelConfigured(definition.key),
  }));
}

/** Normalises a phone number to a compact E.164-looking string, or null. */
export function normalizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[\s()\-.]/g, "");
  if (!/^\+?\d{8,15}$/.test(cleaned)) return null;
  return cleaned.startsWith("+") ? cleaned : `+${cleaned}`;
}

/** `{{first_name}}` style merge fields; unknown keys are left untouched. */
export function renderTemplate(template: string, vars: Record<string, string | null | undefined>) {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key: string) => {
    const value = vars[key];
    return value === undefined || value === null ? match : value;
  });
}

export function recipientName(name: string) {
  return name.trim().split(/\s+/)[0] ?? name;
}

export interface Recipient {
  id: string;
  name: string;
  to: string;
}

/**
 * Resolves an audience into deliverable recipients for the chosen channel.
 * Records without a usable address are skipped rather than queued as failures.
 */
export function campaignRecipients(input: {
  audience: CampaignAudience;
  channel: Channel;
  clients: Client[];
  leads: Lead[];
}): Recipient[] {
  const usable = (address: string | null | undefined) => {
    if (!address) return false;
    return input.channel === "email" ? /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address) : true;
  };

  const fromClients = (rows: Client[]) =>
    rows
      .filter((row) => row.status !== "archived")
      .map((row) => ({
        id: row.id,
        name: row.name,
        raw: input.channel === "email" ? row.email : row.phone,
      }))
      .filter((row) => usable(row.raw))
      .map((row) => ({
        id: row.id,
        name: row.name,
        to: input.channel === "email" ? (row.raw as string) : (normalizePhone(row.raw) as string),
      }))
      .filter((row) => Boolean(row.to));

  const fromLeads = (rows: Lead[]) =>
    rows
      .filter((row) => row.status !== "converted" && row.status !== "lost")
      .map((row) => ({
        id: row.id,
        name: row.name,
        raw: input.channel === "email" ? row.email : row.phone,
      }))
      .filter((row) => usable(row.raw))
      .map((row) => ({
        id: row.id,
        name: row.name,
        to: input.channel === "email" ? (row.raw as string) : (normalizePhone(row.raw) as string),
      }))
      .filter((row) => Boolean(row.to));

  const rows =
    input.audience === "leads"
      ? fromLeads(input.leads)
      : input.audience === "active-clients"
        ? fromClients(input.clients.filter((row) => row.status === "active"))
        : fromClients(input.clients);

  // De-duplicate by address: one message per human, not per record.
  const seen = new Set<string>();
  return rows.filter((row) => {
    const key = row.to.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export const AUDIENCES: Array<{ key: CampaignAudience; label: string; description: string }> = [
  { key: "clients", label: "All clients", description: "Every non-archived client" },
  {
    key: "active-clients",
    label: "Active clients",
    description: "Clients with an active status",
  },
  { key: "leads", label: "Open leads", description: "Leads that are not won or lost" },
];

type DeliveryPatch = Pick<
  ChannelMessage,
  "status" | "provider" | "providerId" | "error" | "sentAt"
>;

async function postEmail(message: ChannelMessage): Promise<DeliveryPatch> {
  if (!emailProvider()) {
    return {
      status: "failed",
      provider: null,
      providerId: null,
      error: missingProviderMessage(),
      sentAt: null,
    };
  }

  const result = await sendViaProvider({
    to: message.to,
    subject: message.subject ?? "ClientDesk update",
    text: message.body,
    html: `<div style="font-family:ui-sans-serif,system-ui,sans-serif;font-size:14px;line-height:1.6;color:#334155;white-space:pre-line">${message.body
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")}</div>`,
  });

  return {
    status: result.error ? "failed" : "sent",
    provider: result.provider === "gmail" ? "gmail-smtp" : result.provider,
    providerId: result.providerId,
    error: result.error,
    sentAt: result.error ? null : new Date().toISOString(),
  };
}

async function postSms(message: ChannelMessage): Promise<DeliveryPatch> {
  const response = await fetch(process.env.SMS_GATEWAY_URL as string, {
    method: "POST",
    headers: {
      authorization: `Bearer ${process.env.SMS_GATEWAY_TOKEN}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      to: message.to,
      message: message.body,
      sender:
        process.env.SMS_SENDER_ID ??
        process.env.EMAIL_FROM?.replace(/.*<|>.*/g, "") ??
        "CLIENTDESK",
    }),
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 300);
    return {
      status: "failed",
      provider: "sms-gateway",
      providerId: null,
      error: `HTTP ${response.status}: ${detail}`,
      sentAt: null,
    };
  }
  const payload = (await response.json().catch(() => ({}))) as { id?: string; messageId?: string };
  return {
    status: "sent",
    provider: "sms-gateway",
    providerId: payload.messageId ?? payload.id ?? null,
    error: null,
    sentAt: new Date().toISOString(),
  };
}

async function postWhatsApp(message: ChannelMessage): Promise<DeliveryPatch> {
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID as string;
  const response = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: message.to.replace(/^\+/, ""),
      type: "text",
      text: { preview_url: false, body: message.body },
    }),
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 300);
    return {
      status: "failed",
      provider: "whatsapp-cloud",
      providerId: null,
      error: `HTTP ${response.status}: ${detail}`,
      sentAt: null,
    };
  }
  const payload = (await response.json().catch(() => ({}))) as {
    messages?: Array<{ id?: string }>;
  };
  return {
    status: "sent",
    provider: "whatsapp-cloud",
    providerId: payload.messages?.[0]?.id ?? null,
    error: null,
    sentAt: new Date().toISOString(),
  };
}

/**
 * Attempts delivery. Returns the message untouched (`queued`) when the channel
 * has no credentials, so nothing is ever reported as sent that was not.
 */
export async function deliverMessage(message: ChannelMessage): Promise<ChannelMessage> {
  if (!channelConfigured(message.channel)) return message;

  try {
    const patch =
      message.channel === "email"
        ? await postEmail(message)
        : message.channel === "sms"
          ? await postSms(message)
          : await postWhatsApp(message);
    const updated = await updateChannelMessage(message.id, patch);
    return updated ?? { ...message, ...patch };
  } catch (error) {
    const patch: DeliveryPatch = {
      status: "failed",
      provider: channelDefinition(message.channel).provider,
      providerId: null,
      error: error instanceof Error ? error.message : String(error),
      sentAt: null,
    };
    const updated = await updateChannelMessage(message.id, patch);
    return updated ?? { ...message, ...patch };
  }
}

/** Queue-then-deliver, the single entry point every caller should use. */
export async function sendChannelMessage(input: {
  userId: string;
  channel: Channel;
  to: string;
  body: string;
  subject?: string | null;
  campaignId?: string | null;
}): Promise<ChannelMessage> {
  const message = await createChannelMessage({
    userId: input.userId,
    channel: input.channel,
    to: input.to,
    body: input.body,
    subject: input.subject ?? null,
    campaignId: input.campaignId ?? null,
  });
  return deliverMessage(message);
}

/** Re-attempts every queued message for a campaign (used by the retry button). */
export async function retryQueued(messages: ChannelMessage[]): Promise<{
  sent: number;
  failed: number;
  queued: number;
}> {
  let sent = 0;
  let failed = 0;
  let queued = 0;
  for (const message of messages) {
    const result = await deliverMessage(message);
    if (result.status === "sent") sent += 1;
    else if (result.status === "failed") failed += 1;
    else queued += 1;
  }
  return { sent, failed, queued };
}
