import Link from "next/link";
import { FileText, Plus, Repeat } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { listInvoices } from "@/lib/repo";
import {
  cn,
  formatDate,
  formatMoney,
  invoiceStatus,
  statusTone,
} from "@/lib/utils";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { SearchBox } from "@/components/forms";

export const dynamic = "force-dynamic";

const TABS = [
  { value: "", label: "All" },
  { value: "draft", label: "Draft" },
  { value: "sent", label: "Sent" },
  { value: "paid", label: "Paid" },
  { value: "overdue", label: "Overdue" },
];

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  const user = await requirePermission("invoices.read");
  const params = await searchParams;
  const invoices = await listInvoices(user.id, {
    search: params.q,
    status: params.status,
  });
  const all = await listInvoices(user.id);

  const currency = user.currency;
  const paidTotal = all
    .filter((invoice) => invoice.status === "paid")
    .reduce((sum, invoice) => sum + invoice.totalCents, 0);
  const openTotal = all
    .filter((invoice) => ["sent", "overdue"].includes(invoice.status))
    .reduce((sum, invoice) => sum + invoice.totalCents, 0);
  const overdueCount = all.filter((i) => i.status === "overdue").length;

  const buildHref = (status: string) => {
    const search = new URLSearchParams();
    if (params.q) search.set("q", params.q);
    if (status) search.set("status", status);
    const query = search.toString();
    return query ? `/invoices?${query}` : "/invoices";
  };

  return (
    <div>
      <PageHeader
        title="Invoices"
        subtitle="Bill clients, follow up on late payments and track what is collected."
        action={
          <>
            <Link href="/invoices/recurring" className="btn-secondary">
              <Repeat className="h-4 w-4" /> Recurring
            </Link>
            <Link href="/invoices/new" className="btn-primary">
              <Plus className="h-4 w-4" /> New invoice
            </Link>
          </>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {[
          { label: "Collected", value: formatMoney(paidTotal, currency), tone: "text-emerald-600" },
          { label: "Awaiting payment", value: formatMoney(openTotal, currency), tone: "text-amber-600" },
          {
            label: "Overdue",
            value: `${overdueCount} invoice${overdueCount === 1 ? "" : "s"}`,
            tone: overdueCount > 0 ? "text-rose-600" : "text-slate-600",
          },
        ].map((stat) => (
          <div key={stat.label} className="card px-4 py-3">
            <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
              {stat.label}
            </p>
            <p className={cn("mt-1 text-lg font-semibold tabular-nums", stat.tone)}>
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
        <SearchBox placeholder="Search invoice or client…" className="sm:w-72" />
      </div>

      <div className="card overflow-hidden">
        {invoices.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-5 w-5" />}
            title={params.q ? "No invoices match" : "No invoices yet"}
            description="Create your first invoice — totals and tax are handled for you."
            action={
              <Link href="/invoices/new" className="btn-primary">
                <Plus className="h-4 w-4" /> New invoice
              </Link>
            }
          />
        ) : (
          <>
            <table className="hidden w-full md:table">
              <thead className="table-head">
                <tr>
                  <th className="px-5 py-3">Invoice</th>
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3">Issued</th>
                  <th className="px-4 py-3">Due</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((invoice) => (
                  <tr key={invoice.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3">
                      <Link
                        href={`/invoices/${invoice.id}`}
                        className="font-mono text-sm font-medium text-slate-800 hover:text-brand-700"
                      >
                        {invoice.number}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        href={`/clients/${invoice.clientId}`}
                        className="text-sm text-slate-700 hover:text-brand-700"
                      >
                        {invoice.clientName}
                      </Link>
                      <p className="text-xs text-slate-400">
                        {invoice.projectName ?? "—"}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600">
                      {formatDate(invoice.issueDate)}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600">
                      {formatDate(invoice.dueDate)}
                    </td>
                    <td className="px-4 py-3 text-right text-sm font-medium tabular-nums text-slate-800">
                      {formatMoney(invoice.totalCents, currency)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={statusTone(invoiceStatus, invoice.status)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <ul className="divide-y divide-slate-100 md:hidden">
              {invoices.map((invoice) => (
                <li key={invoice.id}>
                  <Link
                    href={`/invoices/${invoice.id}`}
                    className="flex items-center gap-3 px-4 py-3.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-sm font-medium text-slate-800">
                        {invoice.number}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {invoice.clientName} · due {formatDate(invoice.dueDate)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-medium tabular-nums text-slate-800">
                        {formatMoney(invoice.totalCents, currency)}
                      </p>
                      <Badge
                        tone={statusTone(invoiceStatus, invoice.status)}
                        className="mt-1"
                      />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
