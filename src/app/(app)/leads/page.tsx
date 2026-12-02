import Link from "next/link";
import { ArrowRight, Plus, Trash2, TrendingUp } from "lucide-react";
import {
  convertLeadAction,
  deleteLeadAction,
  setLeadStatusAction,
} from "@/app/actions/leads";
import { AutoForm, InlineSelect, SearchBox } from "@/components/forms";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { listLeads, listUsers } from "@/lib/repo";
import { can } from "@/lib/permissions";
import {
  cn,
  daysUntil,
  formatDateShort,
  formatMoney,
  leadStatusTone,
  statusTone,
} from "@/lib/utils";

export const dynamic = "force-dynamic";

const TABS = [
  { value: "", label: "All" },
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "qualified", label: "Qualified" },
  { value: "proposal", label: "Proposal" },
  { value: "negotiation", label: "Negotiation" },
  { value: "converted", label: "Converted" },
  { value: "lost", label: "Lost" },
];

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  const user = await requirePermission("leads.read");
  const params = await searchParams;
  const [leads, allLeads, users] = await Promise.all([
    listLeads({ search: params.q, status: params.status }),
    listLeads(),
    listUsers(),
  ]);

  const openLeads = allLeads.filter(
    (lead) => !["converted", "lost"].includes(lead.status),
  );
  const pipelineValue = openLeads.reduce((sum, lead) => sum + lead.valueCents, 0);
  const qualified = allLeads.filter((lead) =>
    ["qualified", "proposal", "negotiation"].includes(lead.status),
  ).length;
  const converted = allLeads.filter((lead) => lead.status === "converted").length;
  const canWrite = can(user.permissions, "leads.write");
  const canManage = can(user.permissions, "leads.manage");

  const buildHref = (status: string) => {
    const search = new URLSearchParams();
    if (params.q) search.set("q", params.q);
    if (status) search.set("status", status);
    const query = search.toString();
    return query ? `/leads?${query}` : "/leads";
  };

  return (
    <div>
      <PageHeader
        title="Leads"
        subtitle="Capture enquiries, qualify them and convert the good ones into clients and deals."
        action={
          canWrite ? (
            <Link href="/leads/new" className="btn-primary">
              <Plus className="h-4 w-4" /> New lead
            </Link>
          ) : null
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Open leads", value: String(openLeads.length) },
          { label: "Working pipeline", value: formatMoney(pipelineValue, user.currency) },
          { label: "Qualified or later", value: String(qualified) },
          { label: "Converted", value: String(converted) },
        ].map((stat) => (
          <div key={stat.label} className="card px-4 py-3">
            <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
              {stat.label}
            </p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="hide-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1">
          {TABS.map((tab) => {
            const active = (params.status ?? "") === tab.value;
            return (
              <Link
                key={tab.label}
                href={buildHref(tab.value)}
                className={cn(
                  "shrink-0 rounded-xl px-3 py-1.5 text-sm font-medium transition",
                  active ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100",
                )}
              >
                {tab.label}
              </Link>
            );
          })}
        </div>
        <SearchBox placeholder="Search name, company, source…" className="sm:w-72" />
      </div>

      <div className="card overflow-hidden">
        {leads.length === 0 ? (
          <EmptyState
            icon={<TrendingUp className="h-5 w-5" />}
            title={params.q ? "No leads match" : "No leads yet"}
            description="Log every enquiry here so nothing is lost between calls."
            action={
              canWrite ? (
                <Link href="/leads/new" className="btn-primary">
                  <Plus className="h-4 w-4" /> Capture a lead
                </Link>
              ) : undefined
            }
          />
        ) : (
          <>
            <table className="hidden w-full lg:table">
              <thead className="table-head">
                <tr>
                  <th className="px-5 py-3">Lead</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3 text-right">Value</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3">Follow-up</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="w-24" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {leads.map((lead) => {
                  const days = daysUntil(lead.followUpDate);
                  const late =
                    days !== null && days < 0 && !["converted", "lost"].includes(lead.status);
                  return (
                    <tr key={lead.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3">
                        <Link href={`/leads/${lead.id}`} className="block">
                          <span className="block text-sm font-medium text-slate-800 hover:text-brand-700">
                            {lead.name}
                          </span>
                          <span className="block text-xs text-slate-500">
                            {lead.company ?? "—"}
                          </span>
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <span className="block text-sm text-slate-700">{lead.email ?? "—"}</span>
                        <span className="block text-xs text-slate-400">{lead.phone ?? ""}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                          {lead.source}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right text-sm font-medium tabular-nums text-slate-800">
                        {formatMoney(lead.valueCents, user.currency)}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">
                        {lead.ownerName ?? "Unassigned"}
                      </td>
                      <td className="px-4 py-3 text-sm">
                        <span className={late ? "font-medium text-rose-600" : "text-slate-600"}>
                          {lead.followUpDate ? formatDateShort(lead.followUpDate) : "—"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {canWrite && !["converted"].includes(lead.status) ? (
                          <AutoForm action={setLeadStatusAction}>
                            <input type="hidden" name="id" value={lead.id} />
                            <InlineSelect
                              name="status"
                              defaultValue={lead.status}
                              options={[
                                { value: "new", label: "New" },
                                { value: "contacted", label: "Contacted" },
                                { value: "qualified", label: "Qualified" },
                                { value: "proposal", label: "Proposal" },
                                { value: "negotiation", label: "Negotiation" },
                                { value: "lost", label: "Lost" },
                              ]}
                            />
                          </AutoForm>
                        ) : (
                          <Badge tone={statusTone(leadStatusTone, lead.status)} />
                        )}
                      </td>
                      <td className="pr-4">
                        <div className="flex items-center justify-end gap-1">
                          {canWrite && !["converted", "lost"].includes(lead.status) ? (
                            <form action={convertLeadAction}>
                              <input type="hidden" name="id" value={lead.id} />
                              <button
                                type="submit"
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-brand-600 hover:bg-brand-50"
                                title="Convert to client + deal"
                              >
                                Convert <ArrowRight className="h-3 w-3" />
                              </button>
                            </form>
                          ) : null}
                          {canManage ? (
                            <form action={deleteLeadAction}>
                              <input type="hidden" name="id" value={lead.id} />
                              <button
                                type="submit"
                                className="rounded p-1.5 text-slate-300 hover:bg-rose-50 hover:text-rose-500"
                                aria-label="Delete lead"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </form>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <ul className="divide-y divide-slate-100 lg:hidden">
              {leads.map((lead) => (
                <li key={lead.id} className="px-4 py-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <Link href={`/leads/${lead.id}`} className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-800">{lead.name}</p>
                      <p className="truncate text-xs text-slate-500">
                        {lead.company ?? lead.source} · {lead.ownerName ?? "Unassigned"}
                      </p>
                    </Link>
                    <Badge tone={statusTone(leadStatusTone, lead.status)} />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                    <span className="tabular-nums">{formatMoney(lead.valueCents, user.currency)}</span>
                    <span>{lead.followUpDate ? `Follow-up ${formatDateShort(lead.followUpDate)}` : "No follow-up"}</span>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      <p className="mt-3 text-xs text-slate-400">
        Showing {leads.length} of {allLeads.length} leads · {users.length} teammates
      </p>
    </div>
  );
}
