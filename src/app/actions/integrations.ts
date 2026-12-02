"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { emailProviderName, retryEmail, sendEmail } from "@/lib/email";
import {
  createPasswordReset,
  createWebhook,
  deleteWebhook,
  listEmailMessages,
  logAudit,
  retryWebhookDelivery,
  setWebhookEnabled,
} from "@/lib/repo";
import type { WebhookEvent } from "@/lib/types";
import { WEBHOOK_EVENTS } from "@/lib/types";
import { resetEmail } from "@/lib/email";

export async function createWebhookAction(form: FormData) {
  const user = await requirePermission("integrations.write");
  const url = String(form.get("url") ?? "").trim();
  if (!/^https:\/\/.+/i.test(url) && !/^http:\/\/localhost(:\d+)?\//i.test(url)) {
    redirect("/integrations?error=url");
  }

  const events = form
    .getAll("events")
    .map(String)
    .filter((event): event is WebhookEvent => WEBHOOK_EVENTS.includes(event as WebhookEvent));

  if (events.length === 0) redirect("/integrations?error=events");

  const webhook = await createWebhook(user.id, {
    url,
    events,
    description: String(form.get("description") ?? "").trim() || null,
  });

  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "integrations",
    action: "create",
    recordId: webhook.id,
    message: `Registered webhook for ${events.join(", ")}`,
  });

  revalidatePath("/integrations");
  redirect("/integrations?saved=webhook");
}

export async function toggleWebhookAction(form: FormData) {
  const user = await requirePermission("integrations.write");
  const webhookId = String(form.get("id") ?? "");
  const enabled = form.get("enabled") === "true";
  await setWebhookEnabled(webhookId, enabled);
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "integrations",
    action: "update",
    recordId: webhookId,
    message: `${enabled ? "Enabled" : "Paused"} a webhook`,
  });
  revalidatePath("/integrations");
  redirect("/integrations");
}

export async function deleteWebhookAction(form: FormData) {
  const user = await requirePermission("integrations.manage");
  const webhookId = String(form.get("id") ?? "");
  await deleteWebhook(webhookId);
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "integrations",
    action: "delete",
    recordId: webhookId,
    message: "Deleted a webhook",
  });
  revalidatePath("/integrations");
  redirect("/integrations?deleted=1");
}

export async function retryDeliveryAction(form: FormData) {
  const user = await requirePermission("integrations.write");
  const deliveryId = String(form.get("id") ?? "");
  const result = await retryWebhookDelivery(deliveryId);
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "integrations",
    action: "retry",
    recordId: deliveryId,
    message: `Retried a webhook delivery (${result[0]?.statusCode ?? "no response"})`,
  });
  revalidatePath("/integrations");
  redirect("/integrations?retried=1");
}

export async function sendTestEmailAction() {
  const user = await requirePermission("integrations.write");
  const message = await sendEmail({
    userId: user.id,
    to: user.email,
    subject: "ClientDesk test email",
    html: `<p>This is a test from ClientDesk.</p><p>Provider: ${emailProviderName() ?? "none configured"}</p>`,
    text: `This is a test from ClientDesk. Provider: ${emailProviderName() ?? "none configured"}`,
    kind: "test",
  });
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "integrations",
    action: "email-test",
    recordId: message.id,
    message: `Test email ${message.status}`,
  });
  revalidatePath("/integrations");
  redirect(`/integrations?mail=${message.status}`);
}

export async function retryEmailAction(form: FormData) {
  await requirePermission("integrations.write");
  const emailId = String(form.get("id") ?? "");
  const message = await retryEmail(emailId);
  revalidatePath("/integrations");
  redirect(`/integrations?mail=${message?.status ?? "queued"}`);
}

/** Issues a one-hour reset link; it is emailed when a provider exists. */
export async function issuePasswordResetAction(form: FormData) {
  const actor = await requirePermission("users.manage");
  const userId = String(form.get("userId") ?? "");
  const { token } = await createPasswordReset(userId);
  const origin = process.env.APP_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const link = `${origin}/login/reset/${token}`;

  const messages = await listEmailMessages({ limit: 1 });
  const targetUser = userId;
  const rendered = resetEmail(link);
  await sendEmail({
    userId: targetUser,
    to: String(form.get("email") ?? ""),
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    kind: "password-reset",
    entityType: "user",
    entityId: userId,
    entityLabel: "Password reset",
  });

  await logAudit({
    userId: actor.id,
    userName: actor.name,
    module: "users",
    action: "password-reset",
    recordId: userId,
    message: `Issued a password reset link (${messages.length ? "outbox active" : "outbox"})`,
  });

  redirect("/integrations?reset=1");
}
