import { Copy, Mail, Pause, Play, RefreshCw, Send, Trash2, Webhook } from "lucide-react";
import {
  createWebhookAction,
  deleteWebhookAction,
  retryDeliveryAction,
  retryEmailAction,
  sendTestEmailAction,
  toggleWebhookAction,
} from "@/app/actions/integrations";
import { SubmitButton } from "@/components/forms";
import { EmptyState, PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { emailProviderName } from "@/lib/email";
import { emailFromAddress, emailTransportStatus } from "@/lib/email-transport";
import {
  listEmailMessages,
  listWebhookDeliveries,
  listWebhooks,
} from "@/lib/repo";
import { can } from "@/lib/permissions";
import { WEBHOOK_EVENTS } from "@/lib/types";
import { formatDate, relativeTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  url: "Webhook URLs must be https:// (localhost http is allowed for testing).",
  events: "Pick at least one event to subscribe to.",
};

const STATUS_TONE: Record<string, string> = {
  sent: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  queued: "bg-amber-50 text-amber-700 ring-amber-200",
  failed: "bg-rose-50 text-rose-700 ring-rose-200",
};

export default async function IntegrationsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string; deleted?: string; mail?: string; retried?: string; reset?: string }>;
}) {
  const user = await requirePermission("integrations.read");
  const params = await searchParams;
  const [webhooks, deliveries, emails] = await Promise.all([
    listWebhooks(),
    listWebhookDeliveries(20),
    listEmailMessages({ limit: 30 }),
  ]);
  const canWrite = can(user.permissions, "integrations.write");
  const canManage = can(user.permissions, "integrations.manage");
  const provider = emailProviderName();
  const sent = emails.filter((email) => email.status === "sent").length;

  return (
    <div>
      <PageHeader
        title="Integrations"
        subtitle="Signed webhooks for everything that happens, and an email outbox you can inspect line by line."
        action={
          canWrite ? (
            <form action={sendTestEmailAction}>
              <button type="submit" className="btn-secondary">
                <Send className="h-4 w-4" /> Send test email
              </button>
            </form>
          ) : null
        }
      />

      {params.error ? (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {ERRORS[params.error] ?? "That did not work."}
        </div>
      ) : null}
      {params.saved ? (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          Webhook registered. It receives the events you ticked, signed with its secret.
        </div>
      ) : null}
      {params.deleted ? (
        <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
          Webhook deleted.
        </div>
      ) : null}
      {params.retried ? (
        <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
          Delivery retried — check the log for the new result.
        </div>
      ) : null}
      {params.reset ? (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          Reset link issued and written to the outbox.
        </div>
      ) : null}
      {params.mail ? (
        <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
          Email {params.mail}. {provider ? "" : "No provider configured, so it stays in the outbox."}
        </div>
      ) : null}

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        {[
          {
            label: "Email provider",
            value:
              provider === "gmail"
                ? `Gmail SMTP (${emailTransportStatus().gmailUser ?? "account"})`
                : provider === "resend"
                  ? "Resend"
                  : "Not configured",
          },
          { label: "Sending as", value: emailFromAddress() },
          { label: "Emails sent", value: `${sent} / ${emails.length}` },
          { label: "Active webhooks", value: String(webhooks.filter((hook) => hook.enabled).length) },
        ].map((stat) => (
          <div key={stat.label} className="card px-4 py-3">
            <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">{stat.label}</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <section className="card overflow-hidden">
            <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3">
              <Webhook className="h-4 w-4 text-brand-600" />
              <h2 className="text-sm font-semibold text-slate-900">Webhooks</h2>
            </div>
            {webhooks.length === 0 ? (
              <EmptyState
                icon={<Webhook className="h-5 w-5" />}
                title="No endpoints yet"
                description="Point a URL at your Zapier, n8n or internal service and it starts receiving signed JSON."
              />
            ) : (
              <ul className="divide-y divide-slate-100">
                {webhooks.map((hook) => (
                  <li key={hook.id} className="px-5 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-mono text-[13px] font-medium text-slate-800">{hook.url}</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {hook.events.join(" · ")}
                          {hook.description ? ` — ${hook.description}` : ""}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-400">
                          Last attempt{" "}
                          {hook.lastAttemptAt
                            ? `${relativeTime(hook.lastAttemptAt)} · HTTP ${hook.lastStatus ?? "—"}`
                            : "never"}
                          {hook.enabled ? "" : " · paused"}
                        </p>
                        <details className="mt-2">
                          <summary className="cursor-pointer text-[11px] font-medium text-slate-500">Signing secret</summary>
                          <div className="mt-1 flex items-center gap-2">
                            <code className="truncate rounded bg-slate-50 px-2 py-1 text-[11px] text-slate-600">{hook.secret}</code>
                            <Copy className="h-3 w-3 text-slate-400" />
                          </div>
                        </details>
                      </div>
                      {canWrite ? (
                        <div className="flex items-center gap-1">
                          <form action={toggleWebhookAction}>
                            <input type="hidden" name="id" value={hook.id} />
                            <input type="hidden" name="enabled" value={hook.enabled ? "false" : "true"} />
                            <button type="submit" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" title={hook.enabled ? "Pause" : "Enable"}>
                              {hook.enabled ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                            </button>
                          </form>
                          {canManage ? (
                            <form action={deleteWebhookAction}>
                              <input type="hidden" name="id" value={hook.id} />
                              <button type="submit" className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600" title="Delete">
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </form>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card overflow-hidden">
            <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3">
              <RefreshCw className="h-4 w-4 text-brand-600" />
              <h2 className="text-sm font-semibold text-slate-900">Delivery log</h2>
            </div>
            {deliveries.length === 0 ? (
              <p className="px-5 py-6 text-sm text-slate-500">
                Nothing delivered yet. Create an invoice or ticket and watch this fill up.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {deliveries.map((delivery) => (
                  <li key={delivery.id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-xs">
                    <span className="min-w-0 truncate text-slate-600">
                      <span className="font-medium text-slate-800">{delivery.event}</span> · attempt {delivery.attempt} ·{" "}
                      {delivery.durationMs}ms
                      {delivery.error ? ` · ${delivery.error.slice(0, 60)}` : ""}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span
                        className={
                          delivery.ok
                            ? "rounded-md bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-700"
                            : "rounded-md bg-rose-50 px-1.5 py-0.5 font-semibold text-rose-700"
                        }
                      >
                        {delivery.statusCode ?? "ERR"}
                      </span>
                      <span className="text-slate-400">{relativeTime(delivery.createdAt)}</span>
                      {canWrite ? (
                        <form action={retryDeliveryAction}>
                          <input type="hidden" name="id" value={delivery.id} />
                          <button type="submit" className="rounded p-1 text-slate-400 hover:text-slate-800" title="Retry">
                            <RefreshCw className="h-3.5 w-3.5" />
                          </button>
                        </form>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card overflow-hidden">
            <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3">
              <Mail className="h-4 w-4 text-brand-600" />
              <h2 className="text-sm font-semibold text-slate-900">Email outbox</h2>
            </div>
            {emails.length === 0 ? (
              <p className="px-5 py-6 text-sm text-slate-500">No mail yet — send a test or create an invoice.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {emails.map((email) => (
                  <li key={email.id} className="flex items-start justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-800">{email.subject}</p>
                      <p className="truncate text-xs text-slate-500">
                        {email.to} · {email.kind} · {formatDate(email.createdAt)}
                        {email.error ? ` · ${email.error}` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase ring-1 ring-inset ${STATUS_TONE[email.status]}`}>
                        {email.status}
                      </span>
                      {canWrite && email.status !== "sent" ? (
                        <form action={retryEmailAction}>
                          <input type="hidden" name="id" value={email.id} />
                          <button type="submit" className="rounded p-1 text-slate-400 hover:text-slate-800" title="Retry">
                            <RefreshCw className="h-3.5 w-3.5" />
                          </button>
                        </form>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="space-y-5">
          {canWrite ? (
            <section className="card h-fit p-5">
              <h2 className="text-sm font-semibold text-slate-900">New webhook</h2>
              <form action={createWebhookAction} className="mt-4 space-y-3">
                <div>
                  <label className="label" htmlFor="url">Endpoint URL</label>
                  <input id="url" name="url" required placeholder="https://hooks.example.com/clientdesk" className="input font-mono text-xs" />
                </div>
                <div>
                  <label className="label" htmlFor="description">Label (optional)</label>
                  <input id="description" name="description" placeholder="Ops Slack relay" className="input" />
                </div>
                <fieldset>
                  <legend className="label">Events</legend>
                  <div className="grid gap-1.5">
                    {WEBHOOK_EVENTS.map((event) => (
                      <label key={event} className="flex items-center gap-2 text-xs text-slate-600">
                        <input type="checkbox" name="events" value={event} className="h-3.5 w-3.5 rounded border-slate-300" />
                        <span className="font-mono text-[11px]">{event}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <SubmitButton className="btn-primary w-full justify-center">Register webhook</SubmitButton>
              </form>
            </section>
          ) : null}

          <section className="card p-5 text-xs text-slate-600">
            <h2 className="text-sm font-semibold text-slate-900">How delivery works</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-4 text-[11px] leading-relaxed">
              <li>Every request is signed: <code className="font-mono">x-clientdesk-signature: v1=HMAC-SHA256(secret, timestamp + body)</code>.</li>
              <li>Five-second timeout, one attempt per event, every result logged. Retry from the log.</li>
              <li>Email goes through Resend when <code className="font-mono">RESEND_API_KEY</code> exists, otherwise through Gmail SMTP when <code className="font-mono">GMAIL_USER</code> + <code className="font-mono">GMAIL_APP_PASSWORD</code> are set; with neither it stays queued here with the rendered HTML in the database.</li>
              <li>Gmail needs a 16-character App Password (Google rejects the normal account password over SMTP). A rejected login is written to the outbox row with Google&apos;s own error text.</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
