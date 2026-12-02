"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import {
  createCampaign,
  deleteCampaign,
  getCampaign,
  listChannelMessages,
  listClients,
  listLeads,
  logAudit,
  updateCampaign,
  createChannelMessage,
  updateChannelMessage,
} from "@/lib/repo";
import {
  AUDIENCES,
  CHANNELS,
  campaignRecipients,
  channelConfigured,
  deliverMessage,
  normalizePhone,
  recipientName,
  renderTemplate,
} from "@/lib/messaging";
import type { CampaignAudience, Channel } from "@/lib/types";

const isChannel = (value: string): value is Channel =>
  CHANNELS.some((channel) => channel.key === value);

const isAudience = (value: string): value is CampaignAudience =>
  AUDIENCES.some((audience) => audience.key === value);

/** Personalisation fields available in campaign copy (local helper). */
function campaignVariables(name: string) {
  return {
    first_name: recipientName(name),
    name,
  };
}

export async function createCampaignAction(form: FormData) {
  const user = await requirePermission("campaigns.write");

  const name = String(form.get("name") ?? "").trim();
  const channel = String(form.get("channel") ?? "email");
  const audience = String(form.get("audience") ?? "clients");
  const subject = String(form.get("subject") ?? "").trim();
  const body = String(form.get("body") ?? "").trim();

  if (!name || !body) redirect("/campaigns?error=required");
  if (!isChannel(channel)) redirect("/campaigns?error=channel");
  if (!isAudience(audience)) redirect("/campaigns?error=audience");

  const campaign = await createCampaign({
    userId: user.id,
    name,
    channel,
    audience,
    subject: channel === "email" ? subject || name : null,
    body,
  });

  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "campaigns",
    action: "create",
    recordId: campaign.id,
    message: `Created ${channel} campaign "${name}" for ${audience}`,
  });

  revalidatePath("/campaigns");
  redirect(`/campaigns?saved=created&id=${campaign.id}`);
}

/**
 * Queues one message per recipient, then attempts delivery. Without provider
 * credentials the messages simply stay `queued` — never marked as sent.
 */
export async function sendCampaignAction(form: FormData) {
  const user = await requirePermission("campaigns.write");
  const campaignId = String(form.get("id") ?? "");

  const campaign = await getCampaign(campaignId);
  if (!campaign) redirect("/campaigns?error=missing");
  if (campaign.status === "sending") redirect("/campaigns?error=busy");

  const [clients, leads] = await Promise.all([listClients(""), listLeads()]);
  const recipients = campaignRecipients({
    audience: campaign.audience,
    channel: campaign.channel,
    clients,
    leads,
  });

  if (recipients.length === 0) {
    await updateCampaign(campaign.id, { status: "failed" });
    redirect("/campaigns?error=no-recipients");
  }

  await updateCampaign(campaign.id, { status: "sending" });

  let sent = 0;
  let failed = 0;
  let queued = 0;

  for (const recipient of recipients) {
    const vars = campaignVariables(recipient.name);
    const message = await createChannelMessage({
      userId: user.id,
      campaignId: campaign.id,
      channel: campaign.channel,
      to: recipient.to,
      subject: campaign.subject ? renderTemplate(campaign.subject, vars) : null,
      body: renderTemplate(campaign.body, vars),
    });
    const delivered = await deliverMessage(message);
    if (delivered.status === "sent") sent += 1;
    else if (delivered.status === "failed") failed += 1;
    else queued += 1;
  }

  const status = sent > 0 && failed === 0 && queued === 0 ? "sent" : "failed";
  await updateCampaign(campaign.id, {
    status: queued === recipients.length ? "draft" : status,
    recipientCount: recipients.length,
    queuedCount: queued,
    sentCount: sent,
    failedCount: failed,
    sentAt: sent > 0 ? new Date().toISOString() : null,
  });

  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "campaigns",
    action: "send",
    recordId: campaign.id,
    message: `Queued ${recipients.length} ${campaign.channel} message(s) for "${campaign.name}" — sent ${sent}, failed ${failed}, still queued ${queued}`,
  });

  revalidatePath("/campaigns");
  redirect(
    `/campaigns?saved=sent&id=${campaign.id}&sent=${sent}&failed=${failed}&queued=${queued}`,
  );
}

export async function deleteCampaignAction(form: FormData) {
  const user = await requirePermission("campaigns.manage");
  const campaignId = String(form.get("id") ?? "");
  const campaign = await getCampaign(campaignId);
  if (campaign) {
    await deleteCampaign(campaignId);
    await logAudit({
      userId: user.id,
      userName: user.name,
      module: "campaigns",
      action: "delete",
      recordId: campaignId,
      message: `Deleted campaign "${campaign.name}" and its queued messages`,
    });
  }
  revalidatePath("/campaigns");
  redirect("/campaigns?saved=deleted");
}

/** Ad-hoc single message — the "send a test" path on the campaigns page. */
export async function sendSingleMessageAction(form: FormData) {
  const user = await requirePermission("campaigns.write");
  const channel = String(form.get("channel") ?? "email");
  const to = String(form.get("to") ?? "").trim();
  const subject = String(form.get("subject") ?? "").trim();
  const body = String(form.get("body") ?? "").trim();

  if (!isChannel(channel) || !to || !body) redirect("/campaigns?error=required");

  const address = channel === "email" ? to : normalizePhone(to);
  if (!address) redirect("/campaigns?error=address");

  const message = await createChannelMessage({
    userId: user.id,
    channel,
    to: address,
    subject: channel === "email" ? subject || "ClientDesk message" : null,
    body,
  });
  const delivered = await deliverMessage(message);

  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "campaigns",
    action: "send-test",
    recordId: message.id,
    message: `${channel} message to ${address} → ${delivered.status}${delivered.provider ? ` via ${delivered.provider}` : ""}`,
  });

  revalidatePath("/campaigns");
  redirect(`/campaigns?saved=test&status=${delivered.status}`);
}

/** Retry every still-queued message belonging to a campaign. */
export async function retryCampaignAction(form: FormData) {
  const user = await requirePermission("campaigns.write");
  const campaignId = String(form.get("id") ?? "");
  const campaign = await getCampaign(campaignId);
  if (!campaign) redirect("/campaigns?error=missing");

  const messages = await listChannelMessages({ campaignId, limit: 500 });
  const queued = messages.filter((message) => message.status === "queued");

  if (queued.length === 0) redirect("/campaigns?error=nothing-to-retry");
  if (!channelConfigured(campaign.channel)) redirect(`/campaigns?error=unconfigured`);

  let sent = 0;
  for (const message of queued) {
    const result = await updateChannelMessage(message.id, { error: null });
    if (!result) continue;
    const delivered = await deliverMessage(result);
    if (delivered.status === "sent") sent += 1;
  }

  await updateCampaign(campaign.id, {
    status: sent > 0 ? "sent" : "failed",
    sentCount: campaign.sentCount + sent,
    queuedCount: Math.max(0, campaign.queuedCount - sent),
  });

  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "campaigns",
    action: "retry",
    recordId: campaign.id,
    message: `Retried ${queued.length} queued message(s) for "${campaign.name}" — ${sent} delivered`,
  });

  revalidatePath("/campaigns");
  redirect(`/campaigns?saved=retried&sent=${sent}`);
}
