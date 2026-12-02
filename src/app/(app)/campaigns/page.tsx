import { Megaphone, Plus, Send, Trash2 } from "lucide-react";
import {
  createCampaignAction,
  deleteCampaignAction,
  retryCampaignAction,
  sendCampaignAction,
  sendSingleMessageAction,
} from "@/app/actions/campaigns";
import { SubmitButton } from "@/components/forms";
import { Badge, EmptyState, PageHeader, SectionCard } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import {
  AUDIENCES,
  CHANNELS,
  campaignRecipients,
  channelConfigured,
  channelStatus,
} from "@/lib/messaging";
import { getCampaign, listCampaigns, listChannelMessages, listClients, listLeads } from "@/lib/repo";
import { formatDate, relativeTime } from "@/lib/utils";
import type { Campaign, ChannelMessage } from "@/lib/types";

export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  required: "A campaign needs a name and a message body.",
  channel: "Pick one of the supported channels.",
  audience: "Pick a valid audience.",
  missing: "That campaign no longer exists.",
  busy: "That campaign is already sending.",
  "no-recipients":
    "Nobody in that audience has an address for this channel — add emails or phone numbers first.",
  "nothing-to-retry": "There are no queued messages left for that campaign.",
  unconfigured:
    "This channel has no credentials yet, so nothing can be delivered. Messages stay queued until the env vars are set.",
  address: "That phone number or email address is not valid.",
};

const SAVED: Record<string, string> = {
  created: "Campaign saved as a draft. Send it when you are ready.",
  deleted: "Campaign and its queued messages were deleted.",
};

const STATUS_TONE: Record<string, string> = {
  draft: "bg-slate-100 text-slate-600 ring-slate-200",
  sending: "bg-amber-50 text-amber-700 ring-amber-200",
  sent: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  failed: "bg-rose-50 text-rose-700 ring-rose-200",
};

const MESSAGE_TONE: Record<string, string> = {
  queued: "bg-slate-100 text-slate-600 ring-slate-200",
  sent: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  failed: "bg-rose-50 text-rose-700 ring-rose-200",
};

function ChannelBadge({ channel }: { channel: string }) {
  const definition = CHANNELS.find((item) => item.key === channel);
  const configured = channelConfigured(channel as (typeof CHANNELS)[number]["key"]);
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-slate-600 uppercase">
      {definition?.label ?? channel}
      <span
        className={`h-1.5 w-1.5 rounded-full ${configured ? "bg-emerald-500" : "bg-amber-400"}`}
        title={configured ? "Provider configured" : "Provider not configured — messages queue"}
      />
    </span>
  );
}

function CampaignCard({
  campaign,
  canWrite,
  canManage,
  audienceSize,
}: {
  campaign: Campaign;
  canWrite: boolean;
  canManage: boolean;
  audienceSize: number | null;
}) {
  return (
    <article className="card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-sm font-semibold text-slate-900">{campaign.name}</p>
            <span
              className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase ring-1 ring-inset ${STATUS_TONE[campaign.status]}`}
            >
              {campaign.status}
            </span>
            <ChannelBadge channel={campaign.channel} />
          </div>
          <p className="mt-1 line-clamp-2 text-xs text-slate-500">{campaign.body}</p>
          <p className="mt-2 text-[11px] text-slate-400">
            {AUDIENCES.find((item) => item.key === campaign.audience)?.label ?? campaign.audience}
            {audienceSize !== null ? ` · ${audienceSize} reachable` : ""} · created{" "}
            {formatDate(campaign.createdAt)}
            {campaign.sentAt ? ` · last send ${relativeTime(campaign.sentAt)}` : ""}
          </p>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-500">
          <span className="rounded-md bg-emerald-50 px-2 py-1 font-medium text-emerald-700">
            {campaign.sentCount} sent
          </span>
          <span className="rounded-md bg-slate-100 px-2 py-1 font-medium text-slate-600">
            {campaign.queuedCount} queued
          </span>
          {campaign.failedCount > 0 ? (
            <span className="rounded-md bg-rose-50 px-2 py-1 font-medium text-rose-700">
              {campaign.failedCount} failed
            </span>
          ) : null}
        </div>
      </div>

      {canWrite ? (
        <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
          <form action={sendCampaignAction}>
            <input type="hidden" name="id" value={campaign.id} />
            <SubmitButton className="btn-secondary" pendingText="Queuing…">
              <Send className="h-3.5 w-3.5" />
              {campaign.status === "draft" ? "Send campaign" : "Send again"}
            </SubmitButton>
          </form>
          {campaign.queuedCount > 0 ? (
            <form action={retryCampaignAction}>
              <input type="hidden" name="id" value={campaign.id} />
              <SubmitButton className="btn-secondary" pendingText="Retrying…">
                Retry {campaign.queuedCount} queued
              </SubmitButton>
            </form>
          ) : null}
          {canManage ? (
            <form action={deleteCampaignAction}>
              <input type="hidden" name="id" value={campaign.id} />
              <SubmitButton className="btn-ghost text-rose-600" pendingText="Deleting…">
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </SubmitButton>
            </form>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

function MessageRow({ message }: { message: ChannelMessage }) {
  return (
    <tr className="border-b border-slate-100 last:border-0">
      <td className="py-2 pr-3 text-xs whitespace-nowrap text-slate-500">
        {relativeTime(message.createdAt)}
      </td>
      <td className="py-2 pr-3">
        <ChannelBadge channel={message.channel} />
      </td>
      <td className="max-w-[220px] truncate py-2 pr-3 text-xs text-slate-700">{message.to}</td>
      <td className="py-2 pr-3">
        <span
          className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase ring-1 ring-inset ${MESSAGE_TONE[message.status]}`}
        >
          {message.status}
        </span>
      </td>
      <td className="max-w-[320px] truncate py-2 text-xs text-slate-500">
        {message.error ?? message.provider ?? "—"}
      </td>
    </tr>
  );
}

export default async function CampaignsPage({
  searchParams,
}: {
  searchParams: Promise<{
    id?: string;
    saved?: string;
    error?: string;
    sent?: string;
    failed?: string;
    queued?: string;
    status?: string;
  }>;
}) {
  const user = await requirePermission("campaigns.read");
  const params = await searchParams;

  const [campaigns, messages, clients, leads] = await Promise.all([
    listCampaigns(),
    listChannelMessages({ limit: 25 }),
    listClients(""),
    listLeads(),
  ]);

  const canWrite = can(user.permissions, "campaigns.write");
  const canManage = can(user.permissions, "campaigns.manage");
  const selected = params.id ? await getCampaign(params.id) : null;
  const channels = channelStatus();

  const reach = (channel: Campaign["channel"], audience: Campaign["audience"]) =>
    campaignRecipients({ audience, channel, clients, leads }).length;

  return (
    <div>
      <PageHeader
        title="Campaigns"
        subtitle="One message, many recipients — email, SMS or WhatsApp. Every message is queued first, then delivered through whichever provider is configured."
        action={
          canWrite ? (
            <a href="#new-campaign" className="btn">
              <Plus className="h-4 w-4" /> New campaign
            </a>
          ) : undefined
        }
      />

      {params.error && ERRORS[params.error] ? (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {ERRORS[params.error]}
        </div>
      ) : null}

      {params.saved && params.saved === "sent" ? (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          Queued {selected?.recipientCount ?? 0} message(s): {params.sent ?? 0} sent,{" "}
          {params.failed ?? 0} failed, {params.queued ?? 0} still queued.
          {Number(params.queued ?? 0) > 0
            ? " Queued messages are waiting for provider credentials — nothing was marked as sent."
            : ""}
        </div>
      ) : null}
      {params.saved && params.saved === "test" ? (
        <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
          Test message recorded with status <strong>{params.status}</strong>
          {params.status === "queued"
            ? " — that channel has no credentials yet, so it is sitting in the outbox."
            : "."}
        </div>
      ) : null}
      {params.saved && params.saved === "retried" ? (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          Retry finished — {params.sent ?? 0} message(s) delivered.
        </div>
      ) : null}
      {params.saved && SAVED[params.saved] ? (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {SAVED[params.saved]}
        </div>
      ) : null}

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        {channels.map((channel) => (
          <div key={channel.key} className="card p-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-slate-900">{channel.label}</p>
              <Badge
                tone={
                  channel.configured
                    ? { label: "configured", className: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" }
                    : { label: "queues only", className: "bg-amber-50 text-amber-700 ring-amber-200", dot: "bg-amber-500" }
                }
              />
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              {channel.configured ? `Delivering via ${channel.provider}.` : channel.hint}
            </p>
            <p className="mt-2 text-[11px] text-slate-400">
              Reachable now: {reach(channel.key, "clients")} clients ·{" "}
              {reach(channel.key, "leads")} leads
            </p>
          </div>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <div className="space-y-3">
          {campaigns.length === 0 ? (
            <div className="card">
              <EmptyState
                icon={<Megaphone className="h-5 w-5" />}
                title="No campaigns yet"
                description="Create one on the right. Nothing is sent until you press send, and every recipient is counted before the first message goes out."
              />
            </div>
          ) : (
            campaigns.map((campaign) => (
              <CampaignCard
                key={campaign.id}
                campaign={campaign}
                canWrite={canWrite}
                canManage={canManage}
                audienceSize={reach(campaign.channel, campaign.audience)}
              />
            ))
          )}

          <SectionCard
            title="Delivery log"
            description="Newest 25 messages across all channels."
          >
            {messages.length === 0 ? (
              <p className="px-5 py-6 text-sm text-slate-500">
                Nothing sent yet. Queued messages appear here immediately, even before a provider
                is configured.
              </p>
            ) : (
              <div className="overflow-x-auto px-5 py-3">
                <table className="w-full text-left">
                  <thead>
                    <tr className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
                      <th className="pb-2 pr-3">When</th>
                      <th className="pb-2 pr-3">Channel</th>
                      <th className="pb-2 pr-3">To</th>
                      <th className="pb-2 pr-3">Status</th>
                      <th className="pb-2">Provider / error</th>
                    </tr>
                  </thead>
                  <tbody>
                    {messages.map((message) => (
                      <MessageRow key={message.id} message={message} />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </div>

        <div className="space-y-4">
          {canWrite ? (
            <section id="new-campaign" className="card h-fit p-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Plus className="h-4 w-4 text-brand-600" /> New campaign
              </h2>
              <form action={createCampaignAction} className="mt-4 space-y-3">
                <div>
                  <label className="label" htmlFor="name">
                    Name
                  </label>
                  <input id="name" name="name" required className="input" placeholder="Eid offer" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label" htmlFor="channel">
                      Channel
                    </label>
                    <select id="channel" name="channel" className="input" defaultValue="email">
                      {CHANNELS.map((channel) => (
                        <option key={channel.key} value={channel.key}>
                          {channel.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label" htmlFor="audience">
                      Audience
                    </label>
                    <select id="audience" name="audience" className="input" defaultValue="clients">
                      {AUDIENCES.map((audience) => (
                        <option key={audience.key} value={audience.key}>
                          {audience.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="label" htmlFor="subject">
                    Subject <span className="text-slate-400">(email only)</span>
                  </label>
                  <input id="subject" name="subject" className="input" placeholder="A quick update" />
                </div>
                <div>
                  <label className="label" htmlFor="body">
                    Message
                  </label>
                  <textarea
                    id="body"
                    name="body"
                    required
                    rows={5}
                    className="input"
                    placeholder={"Hi {{first_name}}, …"}
                  />
                  <p className="mt-1 text-[11px] text-slate-400">
                    Personalise with <code>{"{{first_name}}"}</code> or <code>{"{{name}}"}</code>.
                  </p>
                </div>
                <div className="flex justify-end">
                  <SubmitButton pendingText="Saving…">Save draft</SubmitButton>
                </div>
              </form>
            </section>
          ) : null}

          {canWrite ? (
            <SectionCard
              title="Send one message"
              description="Test a channel without building a campaign."
            >
              <form action={sendSingleMessageAction} className="space-y-3 p-5">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label" htmlFor="test-channel">
                      Channel
                    </label>
                    <select id="test-channel" name="channel" className="input" defaultValue="email">
                      {CHANNELS.map((channel) => (
                        <option key={channel.key} value={channel.key}>
                          {channel.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label" htmlFor="to">
                      To
                    </label>
                    <input id="to" name="to" required className="input" placeholder="you@studio.com" />
                  </div>
                </div>
                <div>
                  <label className="label" htmlFor="test-subject">
                    Subject <span className="text-slate-400">(email)</span>
                  </label>
                  <input id="test-subject" name="subject" className="input" />
                </div>
                <div>
                  <label className="label" htmlFor="test-body">
                    Message
                  </label>
                  <textarea id="test-body" name="body" required rows={3} className="input" />
                </div>
                <div className="flex justify-end">
                  <SubmitButton pendingText="Queuing…">Queue message</SubmitButton>
                </div>
              </form>
            </SectionCard>
          ) : null}
        </div>
      </div>
    </div>
  );
}
