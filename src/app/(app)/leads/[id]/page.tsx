import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Building2, CalendarClock, Mail, Phone } from "lucide-react";
import {
  convertLeadAction,
  deleteLeadAction,
  updateLeadAction,
} from "@/app/actions/leads";
import { LeadForm } from "@/components/LeadForm";
import { Badge, PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { getLead, listUsers } from "@/lib/repo";
import { can } from "@/lib/permissions";
import { formatDateShort, formatDate, formatMoney, leadStatusTone, statusTone } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function LeadDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePermission("leads.read");
  const { id } = await params;
  const [lead, users] = await Promise.all([getLead(id), listUsers()]);
  if (!lead) notFound();

  const canWrite = can(user.permissions, "leads.write");
  const canManage = can(user.permissions, "leads.manage");
  const open = !["converted", "lost"].includes(lead.status);

  return (
    <div className="mx-auto max-w-5xl">
      <Link href="/leads" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> Leads
      </Link>

      <PageHeader
        title={lead.name}
        subtitle={[lead.company, lead.service, lead.source].filter(Boolean).join(" · ")}
        action={<Badge tone={statusTone(leadStatusTone, lead.status)} />}
      />

      <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
        <div className="space-y-5">
          {open && canWrite ? (
            <section className="card border-brand-200 bg-brand-50/40 p-5">
              <h2 className="text-sm font-semibold text-slate-900">Convert this lead</h2>
              <p className="mt-1 text-xs text-slate-600">
                Creates a client from this lead and opens a deal with the same value — once, no duplicates.
              </p>
              <form action={convertLeadAction} className="mt-3 flex flex-wrap items-center gap-3">
                <input type="hidden" name="id" value={lead.id} />
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input type="checkbox" name="createDeal" defaultChecked className="h-4 w-4 rounded border-slate-300" />
                  Also create a deal ({formatMoney(lead.valueCents, user.currency)})
                </label>
                <button type="submit" className="btn-primary">
                  Convert <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            </section>
          ) : null}

          {lead.status === "converted" ? (
            <section className="card p-5">
              <h2 className="text-sm font-semibold text-slate-900">Converted</h2>
              <p className="mt-1 text-xs text-slate-600">
                Converted {lead.convertedAt ? formatDate(lead.convertedAt) : "earlier"}.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {lead.convertedClientId ? (
                  <Link href={`/clients/${lead.convertedClientId}`} className="btn-secondary">
                    Open client
                  </Link>
                ) : null}
                {lead.convertedDealId ? (
                  <Link href={`/deals/${lead.convertedDealId}/edit`} className="btn-secondary">
                    Open deal
                  </Link>
                ) : null}
              </div>
            </section>
          ) : null}

          {canWrite ? (
            <LeadForm
              action={updateLeadAction}
              lead={lead}
              owners={users.map((item) => ({ id: item.id, name: item.name }))}
              cancelHref="/leads"
            />
          ) : (
            <section className="card p-5">
              <h2 className="text-sm font-semibold text-slate-900">Notes</h2>
              <p className="mt-2 text-sm whitespace-pre-line text-slate-600">
                {lead.notes ?? "No notes recorded."}
              </p>
            </section>
          )}
        </div>

        <aside className="space-y-4">
          <section className="card p-4">
            <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Snapshot</h2>
            <dl className="mt-3 space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Value</dt>
                <dd className="font-semibold tabular-nums text-slate-900">{formatMoney(lead.valueCents, user.currency)}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Priority</dt>
                <dd className="text-slate-800 capitalize">{lead.priority}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Owner</dt>
                <dd className="text-slate-800">{lead.ownerName ?? "Unassigned"}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Follow-up</dt>
                <dd className="text-slate-800">
                  {lead.followUpDate ? formatDateShort(lead.followUpDate) : "—"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Created</dt>
                <dd className="text-slate-800">{formatDateShort(lead.createdAt)}</dd>
              </div>
            </dl>
          </section>

          <section className="card p-4">
            <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Contact</h2>
            <ul className="mt-3 space-y-2.5 text-sm">
              {lead.email ? (
                <li className="flex items-center gap-2 text-slate-700">
                  <Mail className="h-4 w-4 text-slate-400" />
                  <a href={`mailto:${lead.email}`} className="truncate hover:text-brand-700">{lead.email}</a>
                </li>
              ) : null}
              {lead.phone ? (
                <li className="flex items-center gap-2 text-slate-700">
                  <Phone className="h-4 w-4 text-slate-400" />
                  <a href={`tel:${lead.phone}`} className="hover:text-brand-700">{lead.phone}</a>
                </li>
              ) : null}
              {lead.company ? (
                <li className="flex items-center gap-2 text-slate-700">
                  <Building2 className="h-4 w-4 text-slate-400" /> {lead.company}
                </li>
              ) : null}
              <li className="flex items-center gap-2 text-slate-700">
                <CalendarClock className="h-4 w-4 text-slate-400" />
                {lead.followUpDate ? formatDateShort(lead.followUpDate) : "No follow-up scheduled"}
              </li>
            </ul>
          </section>

          {canManage ? (
            <form action={deleteLeadAction}>
              <input type="hidden" name="id" value={lead.id} />
              <button type="submit" className="w-full rounded-xl border border-rose-200 px-3 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50">
                Delete lead
              </button>
            </form>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
