import assert from "node:assert/strict";
import test from "node:test";
import {
  emailFromAddress,
  emailProvider,
  emailTransportStatus,
  gmailConfig,
  missingProviderMessage,
  providerHint,
  sendViaProvider,
  type GmailSender,
} from "../src/lib/email-transport";

const clearEnv = () => {
  for (const key of [
    "RESEND_API_KEY",
    "GMAIL_USER",
    "GMAIL_APP_PASSWORD",
    "EMAIL_FROM",
    "GMAIL_SMTP_HOST",
    "GMAIL_SMTP_PORT",
    "GMAIL_SMTP_SECURE",
  ]) {
    delete process.env[key];
  }
};

const envelope = {
  to: "client@example.com",
  subject: "Invoice INV-0007",
  html: "<p>Hello</p>",
  text: "Hello",
};

test("with nothing configured mail stays queued and says why", async () => {
  clearEnv();
  assert.equal(emailProvider(), null);
  assert.equal(gmailConfig(), null);
  assert.equal(providerHint(null), "none");
  assert.match(missingProviderMessage(), /GMAIL_USER/);

  const result = await sendViaProvider(envelope);
  assert.equal(result.providerId, null);
  assert.match(result.error ?? "", /No email provider configured/);
});

test("a Gmail App Password wins only when Resend is absent, and never uses a blank one", async () => {
  clearEnv();
  process.env.GMAIL_USER = "omorfaruk22571@gmail.com";
  process.env.GMAIL_APP_PASSWORD = "abcd efgh ijkl mnop";
  assert.equal(emailProvider(), "gmail");
  // Google renders App Passwords in four groups; the whitespace is cosmetic.
  assert.equal(gmailConfig()?.password, "abcdefghijklmnop");

  process.env.RESEND_API_KEY = "re_test";
  assert.equal(emailProvider(), "resend");

  delete process.env.GMAIL_APP_PASSWORD;
  delete process.env.RESEND_API_KEY;
  process.env.GMAIL_USER = "omorfaruk22571@gmail.com";
  assert.equal(emailProvider(), null);
  assert.equal(gmailConfig(), null);
});

test("Gmail defaults to smtp.gmail.com:465 TLS and can be overridden", () => {
  clearEnv();
  process.env.GMAIL_USER = "studio@example.com";
  process.env.GMAIL_APP_PASSWORD = "app-password-16";

  const config = gmailConfig();
  assert.equal(config?.host, "smtp.gmail.com");
  assert.equal(config?.port, 465);
  assert.equal(config?.secure, true);
  assert.equal(config?.from, "ClientDesk <studio@example.com>");

  process.env.GMAIL_SMTP_HOST = "smtp.custom.test";
  process.env.GMAIL_SMTP_PORT = "587";
  process.env.GMAIL_SMTP_SECURE = "false";
  process.env.EMAIL_FROM = "Northstar <billing@northstar.studio>";

  const overridden = gmailConfig();
  assert.equal(overridden?.host, "smtp.custom.test");
  assert.equal(overridden?.port, 587);
  assert.equal(overridden?.secure, false);
  assert.equal(emailFromAddress(), "Northstar <billing@northstar.studio>");
});

test("Gmail delivery stores the SMTP Message-ID and reports failures as text", async () => {
  clearEnv();
  process.env.GMAIL_USER = "omorfaruk22571@gmail.com";
  process.env.GMAIL_APP_PASSWORD = "apppassword";

  const captured: Array<{ to: string; from: string; subject: string }> = [];
  const sender: GmailSender = async (config, message, from) => {
    assert.equal(config.user, "omorfaruk22571@gmail.com");
    captured.push({ to: message.to, from, subject: message.subject });
    return { messageId: "<abc@smtp.gmail.com>" };
  };

  const sent = await sendViaProvider(envelope, { gmailSender: sender });
  assert.deepEqual(sent, {
    provider: "gmail",
    providerId: "<abc@smtp.gmail.com>",
    error: null,
  });
  assert.deepEqual(captured, [
    {
      to: "client@example.com",
      from: "ClientDesk <omorfaruk22571@gmail.com>",
      subject: "Invoice INV-0007",
    },
  ]);

  const rejected = await sendViaProvider(envelope, {
    gmailSender: async () => {
      throw new Error("Invalid login: 535-5.7.8 Username and Password not accepted");
    },
  });
  assert.equal(rejected.providerId, null);
  assert.match(rejected.error ?? "", /535-5\.7\.8/);
});

test("Resend is used over HTTPS and its HTTP errors are preserved", async () => {
  clearEnv();
  process.env.RESEND_API_KEY = "re_123";
  const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
  const original = globalThis.fetch;

  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), body: JSON.parse(String(init?.body ?? "{}")) });
    return new Response(JSON.stringify({ id: "em_42" }), { status: 200 });
  }) as typeof fetch;

  try {
    const sent = await sendViaProvider(envelope);
    assert.deepEqual(sent, { provider: "resend", providerId: "em_42", error: null });
    assert.equal(calls[0].url, "https://api.resend.com/emails");
    assert.equal(calls[0].body.from, "ClientDesk <onboarding@resend.dev>");
    assert.deepEqual(calls[0].body.to, ["client@example.com"]);

    globalThis.fetch = (async () =>
      new Response("domain is not verified", { status: 403 })) as typeof fetch;
    const failed = await sendViaProvider(envelope);
    assert.equal(failed.providerId, null);
    assert.match(failed.error ?? "", /HTTP 403: domain is not verified/);
  } finally {
    globalThis.fetch = original;
  }
});

test("status still names the account while the App Password is missing", () => {
  clearEnv();
  process.env.GMAIL_USER = "omorfaruk22571@gmail.com";
  const status = emailTransportStatus();
  assert.equal(status.provider, null);
  assert.equal(status.gmailConfigured, false);
  assert.equal(status.gmailUser, "omorfaruk22571@gmail.com");
});

test("the public status probe never leaks the App Password", async () => {
  clearEnv();
  process.env.GMAIL_USER = "omorfaruk22571@gmail.com";
  process.env.GMAIL_APP_PASSWORD = "super-secret-app-password";
  const status = emailTransportStatus();
  assert.equal(status.provider, "gmail");
  assert.equal(status.gmailConfigured, true);
  assert.equal(status.gmailUser, "omorfaruk22571@gmail.com");
  assert.equal(status.from, "ClientDesk <omorfaruk22571@gmail.com>");
  assert.equal(JSON.stringify(status).includes("super-secret"), false);
  assert.equal(providerHint("gmail"), "gmail-smtp");
});
