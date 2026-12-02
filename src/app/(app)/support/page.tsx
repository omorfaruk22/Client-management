import Link from "next/link";
import { LifeBuoy, Plus } from "lucide-react";
import { SearchBox } from "@/components/forms";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { listTickets } from "@/lib/repo";
import { can } from "@/lib/permissions";
import { cn, formatDateShort, relativeTime, statusTone } from "@/lib/utils";

export const dynamic = "force-dynamic";

const STATUS_TONE = {
  open: { label: "Open", className: "bg-sky-50 text-sky-700 ring-sky-200", dot: "bg-sky-500" },
  in_progress: { label: "In progress", className: "bg-brand-50 text-brand-700 ring-brand-200", dot: "bg-brand-500" },
  waiting: { label: "Waiting on client", className: "bg-amber-50 text-amber-700 ring-amber-200", dot: "bg-amber-500" },
  resolved: { label: "Resolved", className: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" },
  closed: { label: "Closed", className: "bg-slate-100 text-slate-600 ring-slate-200", dot: "bg-slate-400" },
};

const PRIORITY_TONE = {
  high: { label: "High", className: "bg-rose-50 text-rose-700 ring-rose-200", dot: "bg-rose-500" },
  medium: { label: "Medium", className: "bg-amber-50 text-amber-700 ring-amber-200", dot: "bg-amber-500" },
  low: { label: "Low", className: "bg-slate-100 text-slate-600 ring-slate-200", dot: "bg-slate-400" },
};

const TABS = ["", "open", "in_progress", "waiting", "resolved", "closed"];

export default async function SupportPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  const user = await requirePermission("support.read");
  const params = await searchParams;
  const [tickets, all] = await Promise.all([
    listTickets({ status: params.status, search: params.q }),
    listTickets(),
  ]);
  const breached = all.filter((ticket) => ticket.slaBreached);

  return (
    <div>
      <PageHeader
        title="Support"
        subtitle="Client issues with an SLA clock. High priority gets 4 hours, medium 24, low 72."
        action={
          can(user.permissions, "support.write") ? (
            <Link href="/support/new" className="btn-primary">
              <Plus className="h-4 w-4" /> New ticket
            </Link>
          ) : null
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {[
          { label: "Open tickets", value: String(all.filter((t) => ["open", "in_progress", "waiting"].includes(t.status)).length) },
          { label: "SLA breached", value: String(breached.length) },
          { label: "Resolved", value: String(all.filter((t) => ["resolved", "closed"].includes(t.status)).length) },
        ].map((stat) => (
          <div key={stat.label} className="card px-4 py-3">
            <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">{stat.label}</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="hide-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1">
          {TABS.map((tab) => {
            const active = (params.status ?? "") === tab;
            const query = new URLSearchParams();
            if (params.q) query.set("q", params.q);
            if (tab) query.set("status", tab);
            const qs = query.toString();
            return (
              <Link
                key={tab || "all"}
                href={qs ? `/support?${qs}` : "/support"}
                className={cn(
                  "shrink-0 rounded-xl px-3 py-1.5 text-sm font-medium capitalize transition",
                  active ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100",
                )}
              >
                {tab.replace("_", " ") || "All"}
              </Link>
            );
          })}
        </div>
        <SearchBox placeholder="Search subject or client…" className="sm:w-72" />
      </div>

      <div className="card overflow-hidden">
        {tickets.length === 0 ? (
          <EmptyState
            icon={<LifeBuoy className="h-5 w-5" />}
            title="No tickets"
            description="Log client issues here so nothing falls through and response times stay visible."
          />
        ) : (
          <ul className="divide-y divide-slate-100">
            {tickets.map((ticket) => (
              <li key={ticket.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5 hover:bg-slate-50/70">
                <div className="min-w-0 flex-1">
                  <Link href={`/support/${ticket.id}`} className="text-sm font-medium text-slate-800 hover:text-brand-700">
                    {ticket.subject}
                  </Link>
                  <p className="truncate text-xs text-slate-500">
                    {ticket.clientName} · {ticket.assigneeName ?? "Unassigned"} · opened {relativeTime(ticket.createdAt)}
                  </p>
                </div>
                {ticket.slaBreached ? (
                  <span className="rounded-md bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-rose-700 uppercase ring-1 ring-rose-200">
                    SLA breached
                  </span>
                ) : ticket.slaDueAt && !["resolved", "closed"].includes(ticket.status) ? (
                  <span className="text-[11px] text-slate-500">Due {formatDateShort(ticket.slaDueAt)}</span>
                ) : null}
                <Badge tone={statusTone(PRIORITY_TONE, ticket.priority)} />
                <Badge tone={statusTone(STATUS_TONE, ticket.status)} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
