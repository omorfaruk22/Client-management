import Link from "next/link";
import { ChevronRight, Plus, Users } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { listClients } from "@/lib/repo";
import {
  clientStatus,
  cn,
  formatMoney,
  statusTone,
} from "@/lib/utils";
import { Avatar, Badge, EmptyState, PageHeader } from "@/components/ui";
import { SearchBox } from "@/components/forms";

export const dynamic = "force-dynamic";

const TABS = [
  { value: "", label: "All" },
  { value: "active", label: "Active" },
  { value: "lead", label: "Leads" },
  { value: "inactive", label: "Inactive" },
  { value: "archived", label: "Archived" },
];

export default async function ClientsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  const user = await requirePermission("clients.read");
  const params = await searchParams;
  const clients = await listClients(user.id, {
    search: params.q,
    status: params.status,
  });

  const buildHref = (status: string) => {
    const search = new URLSearchParams();
    if (params.q) search.set("q", params.q);
    if (status) search.set("status", status);
    const query = search.toString();
    return query ? `/clients?${query}` : "/clients";
  };

  return (
    <div>
      <PageHeader
        title="Clients"
        subtitle="Everyone you work with, their projects and what they still owe."
        action={
          <Link href="/clients/new" className="btn-primary">
            <Plus className="h-4 w-4" /> New client
          </Link>
        }
      />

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
                  active
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100",
                )}
              >
                {tab.label}
              </Link>
            );
          })}
        </div>
        <SearchBox placeholder="Search name, company, tag…" className="sm:w-72" />
      </div>

      <div className="card overflow-hidden">
        {clients.length === 0 ? (
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title={params.q ? "No clients match that search" : "No clients yet"}
            description={
              params.q
                ? "Try a different name, company or tag."
                : "Add your first client and start tracking projects and invoices."
            }
            action={
              !params.q ? (
                <Link href="/clients/new" className="btn-primary">
                  <Plus className="h-4 w-4" /> Add client
                </Link>
              ) : undefined
            }
          />
        ) : (
          <>
            {/* Desktop table */}
            <table className="hidden w-full md:table">
              <thead className="table-head">
                <tr>
                  <th className="px-5 py-3">Client</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3 text-center">Projects</th>
                  <th className="px-4 py-3 text-center">Open tasks</th>
                  <th className="px-4 py-3 text-right">Outstanding</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {clients.map((client) => (
                  <tr key={client.id} className="group hover:bg-slate-50/70">
                    <td className="px-5 py-3">
                      <Link href={`/clients/${client.id}`} className="flex items-center gap-3">
                        <Avatar name={client.name} />
                        <span>
                          <span className="block text-sm font-medium text-slate-800 group-hover:text-brand-700">
                            {client.name}
                          </span>
                          <span className="block text-xs text-slate-500">
                            {client.company ?? "—"}
                          </span>
                        </span>
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <span className="block text-sm text-slate-700">
                        {client.email ?? "—"}
                      </span>
                      <span className="block text-xs text-slate-400">
                        {client.phone ?? ""}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center text-sm tabular-nums text-slate-600">
                      {client.projectCount}
                    </td>
                    <td className="px-4 py-3 text-center text-sm tabular-nums text-slate-600">
                      {client.openTaskCount}
                    </td>
                    <td className="px-4 py-3 text-right text-sm font-medium tabular-nums text-slate-800">
                      {client.outstandingCents > 0
                        ? formatMoney(client.outstandingCents, user.currency)
                        : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={statusTone(clientStatus, client.status)} />
                    </td>
                    <td className="pr-4 text-right">
                      <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-slate-500" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Mobile cards */}
            <ul className="divide-y divide-slate-100 md:hidden">
              {clients.map((client) => (
                <li key={client.id}>
                  <Link
                    href={`/clients/${client.id}`}
                    className="flex items-center gap-3 px-4 py-3.5"
                  >
                    <Avatar name={client.name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-800">
                        {client.name}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {client.company ?? client.email ?? "—"}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <Badge tone={statusTone(clientStatus, client.status)} />
                      {client.outstandingCents > 0 ? (
                        <span className="text-[11px] font-medium tabular-nums text-amber-600">
                          {formatMoney(client.outstandingCents, user.currency)} due
                        </span>
                      ) : null}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      {clients.length > 0 ? (
        <p className="mt-3 text-xs text-slate-400">
          Showing {clients.length} client{clients.length === 1 ? "" : "s"}
        </p>
      ) : null}
    </div>
  );
}
