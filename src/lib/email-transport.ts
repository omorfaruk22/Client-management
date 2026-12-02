/**
 * Outbound email transport shared by the invoice/payment outbox and campaigns.
 *
 * Two providers, both optional:
 *   - Resend over HTTPS            RESEND_API_KEY (+ EMAIL_FROM)
 *   - Gmail / Google Workspace SMTP GMAIL_USER + GMAIL_APP_PASSWORD (+ EMAIL_FROM)
 *
 * Resend wins when both are configured. With neither, callers keep the message
 * as `queued` and record why — nothing is ever marked sent that a provider did
 * not accept.
 *
 * Gmail notes
 * -----------
 * Google no longer accepts a normal account password over SMTP ("Username and
 * Password not accepted"), so `GMAIL_APP_PASSWORD` must be a 16-character App
 * Password generated at myaccount.google.com/apppasswords after 2-Step
 * Verification is turned on. The account password is never used here.
 */

export type EmailProvider = "resend" | "gmail";

export type EmailEnvelope = {
  to: string;
  subject: string;
  html?: string | null;
  text?: string | null;
};

export type DeliveryResult = {
  provider: EmailProvider;
  providerId: string | null;
  error: string | null;
};

export type GmailConfig = {
  user: string;
  password: string;
  host: string;
  port: number;
  secure: boolean;
  from: string;
};

/** Whitespace in an App Password is cosmetic; Google shows it as four groups. */
const appPassword = (raw: string) => raw.replace(/\s+/g, "");

const looksLikeEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

export function gmailConfig(): GmailConfig | null {
  const user = process.env.GMAIL_USER?.trim();
  const password = appPassword(process.env.GMAIL_APP_PASSWORD ?? "");
  if (!user || !password || !looksLikeEmail(user)) return null;

  return {
    user,
    password,
    host: process.env.GMAIL_SMTP_HOST?.trim() || "smtp.gmail.com",
    port: Number.parseInt(process.env.GMAIL_SMTP_PORT ?? "", 10) || 465,
    secure: (process.env.GMAIL_SMTP_SECURE ?? "true") !== "false",
    from: process.env.EMAIL_FROM?.trim() || `ClientDesk <${user}>`,
  };
}

export function resendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

/** Which provider will be used right now, or null when mail stays queued. */
export function emailProvider(): EmailProvider | null {
  if (resendConfigured()) return "resend";
  if (gmailConfig()) return "gmail";
  return null;
}

/** From header: explicit EMAIL_FROM, else the Gmail account, else Resend's demo sender. */
export function emailFromAddress(): string {
  const explicit = process.env.EMAIL_FROM?.trim();
  if (explicit) return explicit;
  const gmail = gmailConfig();
  if (gmail) return `ClientDesk <${gmail.user}>`;
  return "ClientDesk <onboarding@resend.dev>";
}

export function providerHint(provider: EmailProvider | null): string {
  if (provider === "resend") return "resend";
  if (provider === "gmail") return "gmail-smtp";
  return "none";
}

/** Human sentence stored on a queued row so an operator knows what to fix. */
export function missingProviderMessage(): string {
  return "No email provider configured — set RESEND_API_KEY or GMAIL_USER + GMAIL_APP_PASSWORD to deliver queued mail.";
}

async function sendWithResend(envelope: EmailEnvelope, from: string): Promise<DeliveryResult> {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [envelope.to],
      subject: envelope.subject,
      html: envelope.html ?? undefined,
      text: envelope.text ?? undefined,
    }),
  });

  if (!response.ok) {
    const detail = (await response.text()).slice(0, 300);
    return { provider: "resend", providerId: null, error: `HTTP ${response.status}: ${detail}` };
  }

  const payload = (await response.json().catch(() => ({}))) as { id?: string };
  return { provider: "resend", providerId: payload.id ?? null, error: null };
}

export type GmailSender = (
  config: GmailConfig,
  envelope: EmailEnvelope,
  from: string,
) => Promise<{ messageId: string | null }>;

/** Real SMTP delivery. Imported lazily so the module stays testable offline. */
const defaultGmailSender: GmailSender = async (config, envelope, from) => {
  const nodemailer = await import("nodemailer");
  const transport = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: { user: config.user, pass: config.password },
    // Gmail's certificate chain is fine, but surface a clear timeout instead of
    // hanging a server action for minutes.
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });

  const info = await transport.sendMail({
    from,
    to: envelope.to,
    subject: envelope.subject,
    html: envelope.html ?? undefined,
    text: envelope.text ?? undefined,
  });
  return { messageId: info.messageId ?? null };
};

/**
 * Sends one envelope through the selected provider.
 *
 * Errors are returned, never thrown, so the caller can persist a `failed` row
 * with the provider's own words (that is what makes a misconfigured App
 * Password obvious in the outbox instead of silent).
 */
export async function sendViaProvider(
  envelope: EmailEnvelope,
  overrides: { gmailSender?: GmailSender; provider?: EmailProvider | null } = {},
): Promise<DeliveryResult> {
  const provider = overrides.provider ?? emailProvider();
  const from = emailFromAddress();

  if (provider === "resend") {
    try {
      return await sendWithResend(envelope, from);
    } catch (error) {
      return {
        provider: "resend",
        providerId: null,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  if (provider === "gmail") {
    const config = gmailConfig();
    if (!config) {
      return { provider: "gmail", providerId: null, error: "Gmail credentials are incomplete." };
    }
    try {
      const sender = overrides.gmailSender ?? defaultGmailSender;
      const result = await sender(config, envelope, from);
      return { provider: "gmail", providerId: result.messageId, error: null };
    } catch (error) {
      return {
        provider: "gmail",
        providerId: null,
        // nodemailer puts the SMTP code in `responseCode` / `code`; include it.
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  return { provider: "resend", providerId: null, error: missingProviderMessage() };
}

/** Public status for the health probe and the integrations screen. */
export function emailTransportStatus() {
  const gmail = gmailConfig();
  return {
    provider: emailProvider(),
    gmailConfigured: Boolean(gmail),
    // Reported even while the App Password is missing, so an operator can see
    // that the account is set up and only the credential is outstanding.
    gmailUser: gmail?.user ?? process.env.GMAIL_USER?.trim() ?? null,
    from: emailFromAddress(),
  };
}

/**
 * Authenticates against Gmail without sending anything (`SMTP verify`).
 *
 * Used by the token-guarded ops probe so a rotated App Password can be checked
 * from production in one request. Never returns the password.
 */
export async function probeGmailAuth(
  overrides: { gmailSender?: unknown } = {},
): Promise<{ configured: boolean; ok: boolean; user: string | null; error: string | null }> {
  const config = gmailConfig();
  if (!config) {
    return { configured: false, ok: false, user: null, error: "Gmail is not configured." };
  }
  try {
    const nodemailer = await import("nodemailer");
    const transport = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: { user: config.user, pass: config.password },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
    await transport.verify();
    return { configured: true, ok: true, user: config.user, error: null };
  } catch (error) {
    return {
      configured: true,
      ok: false,
      user: config.user,
      error: (error instanceof Error ? error.message : String(error)).slice(0, 300),
    };
  }
}
