import Link from "next/link";
import { Mail, MessageCircle, MessagesSquare, Phone, Plus } from "lucide-react";
import { createInteractionAction } from "@/app/actions/communications";
import { SearchBox, SubmitButton } from "@/components/forms";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { clientOptions, listInteractions } from "@/lib/repo";
import { can } from "@/lib/permissions";
import { cn, formatDate, relativeTime, toCents } from "@/lib/utils";

export const dynamic = "force-dynamic";

const TYPES = [
  { key: "call", label: "Call", icon: Phone },
  { key: "email", label: "Email", icon: Mail },
  { key: "meeting", label: "Meeting", icon: MessagesSquare },
  { key: "whatsapp", label: "WhatsApp", icon: MessageCircle },
  { key: "note", label: "Note", icon: Plus },
];

const TONE: Record<string, { label: string; className: string; dot: string }> = {
  call: { label: "Call", className: "bg-sky-50 text-sky-700 ring-sky-200", dot: "bg-sky-500" },
  email: { label: "Email", className: "bg-violet-50 text-violet-700 ring-violet-200", dot: "bg-violet-500" },
  meeting: { label: "Meeting", className: "bg-brand-50 text-brand-700 ring-brand-200", dot: "bg-brand-500" },
  whatsapp: { label: "WhatsApp", className: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" },
  note: { label: "Note", className: "bg-slate-100 text-slate-600 ring-slate-200", dot: "bg-slate-400" },
};

export default async function CommunicationsPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; q?: string; error?: string; saved?: string }>;
}) {
  const user = await requirePermission("communications.read");
  const params = await searchParams;
  const [interactions, clients] = await Promise.all([
    listInteractions({ type: params.type, search: params.q }),
    clientOptions(user.id),
  ]);
  const canWrite = can(user.permissions, "communications.write");
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();
  const thisWeek = (await listInteractions({ limit: 500 })).filter(
    (item) => item.occurredAt >= weekAgo,
  );

  return (
    <div>
      <PageHeader
        title="Communications"
        subtitle="Every call, email, meeting and WhatsApp — so the next person knows the history."
      />

      {params.error ? (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          Pick a client and write a subject.
        </div>
      ) : null}
      {params.saved ? (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          Logged. It now shows on the client profile too.
        </div>
      ) : null}

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="hide-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1">
          <Link
            href="/communications"
            className={cn(
              "shrink-0 rounded-xl px-3 py-1.5 text-sm font-medium transition",
              !params.type ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100",
            )}
          >
            All
          </Link>
          {TYPES.map((type) => (
            <Link
              key={type.key}
              href={`/communications?type=${type.key}`}
              className={cn(
                "shrink-0 rounded-xl px-3 py-1.5 text-sm font-medium transition",
                params.type === type.key ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100",
              )}
            >
              {type.label}
            </Link>
          ))}
        </div>
        <SearchBox placeholder="Search subject, body, client…" className="sm:w-72" />
      </div>

      <p className="mb-3 text-xs text-slate-500">
        {thisWeek.length} interactions in the last 7 days · {interactions.length} shown
      </p>

      <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
        <div className="card overflow-hidden">
          {interactions.length === 0 ? (
            <EmptyState
              icon={<MessagesSquare className="h-5 w-5" />}
              title="No interactions logged"
              description="Log the first call or meeting and the timeline starts building itself."
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {interactions.map((item) => (
                <li key={item.id} className="flex items-start gap-3 px-5 py-3.5">
                  <Badge tone={TONE[item.type] ?? TONE.note} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-800">{item.subject}</p>
                    <p className="truncate text-xs text-slate-500">
                      {item.clientName} · {item.ownerName ?? "—"} · {formatDate(item.occurredAt)}
                      {item.durationMinutes ? ` · ${item.durationMinutes} min` : ""}
                    </p>
                    {item.body ? (
                      <p className="mt-1 line-clamp-2 text-xs text-slate-500">{item.body}</p>
                    ) : null}
                  </div>
                  <span className="shrink-0 text-[11px] text-slate-400">{relativeTime(item.occurredAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {canWrite ? (
          <section className="card h-fit p-5">
            <h2 className="text-sm font-semibold text-slate-900">Log an interaction</h2>
            <form action={createInteractionAction} className="mt-4 space-y-3">
              <div>
                <label className="label" htmlFor="clientId">Client</label>
                <select id="clientId" name="clientId" required className="input">
                  {clients.map((client) => (
                    <option key={client.id} value={client.id}>
                      {client.name}{client.company ? ` — ${client.company}` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="type">Type</label>
                  <select id="type" name="type" className="input" defaultValue="call">
                    {TYPES.map((type) => (
                      <option key={type.key} value={type.key}>{type.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="durationMinutes">Minutes</label>
                  <input id="durationMinutes" name="durationMinutes" type="number" min="0" className="input" placeholder="30" />
                </div>
              </div>
              <div>
                <label className="label" htmlFor="subject">Subject</label>
                <input id="subject" name="subject" required className="input" placeholder="Kick-off call" />
              </div>
              <div>
                <label className="label" htmlFor="occurredAt">When</label>
                <input id="occurredAt" name="occurredAt" type="datetime-local" className="input" />
              </div>
              <div>
                <label className="label" htmlFor="body">Notes</label>
                <textarea id="body" name="body" rows={3} className="input resize-y" placeholder="What was discussed, what happens next…" />
              </div>
              <SubmitButton className="btn-primary w-full justify-center">Save interaction</SubmitButton>
            </form>
          </section>
        ) : null}
      </div>
    </div>
  );
}
