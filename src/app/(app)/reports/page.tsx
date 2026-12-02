import Link from "next/link";
import { Download, TrendingUp } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { reportData } from "@/lib/repo";
import { formatCompactMoney, formatMoney } from "@/lib/utils";

export const dynamic = "force-dynamic";

const EXPORTS = [
  { type: "invoices", label: "Invoices" },
  { type: "payments", label: "Payments" },
  { type: "expenses", label: "Expenses" },
  { type: "clients", label: "Clients" },
  { type: "leads", label: "Leads" },
  { type: "deals", label: "Deals" },
  { type: "tickets", label: "Tickets" },
];

export default async function ReportsPage() {
  const user = await requirePermission("reports.read");
  const { months, expenseByCategory, totals } = await reportData();
  const currency = user.currency;
  const maxValue = Math.max(
    ...months.map((month) =>
      Math.max(month.invoicedCents, month.collectedCents, month.expenseCents),
    ),
    1,
  );
  const maxCategory = Math.max(...expenseByCategory.map(([, cents]) => cents), 1);

  return (
    <div>
      <PageHeader
        title="Reports"
        subtitle="Invoiced, collected and spent — the three numbers that decide whether the studio is healthy."
        action={
          <Link href="/api/export/invoices?format=csv" className="btn-secondary" prefetch={false}>
            <Download className="h-4 w-4" /> Export invoices (CSV)
          </Link>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Invoiced", value: formatMoney(totals.invoicedCents, currency), hint: "All time" },
          { label: "Collected", value: formatMoney(totals.collectedCents, currency), hint: "Net of refunds" },
          { label: "Outstanding", value: formatMoney(totals.outstandingCents, currency), hint: "Still owed" },
          { label: "Approved spend", value: formatMoney(totals.expenseCents, currency), hint: `${formatMoney(totals.pendingExpenseCents, currency)} pending` },
        ].map((stat) => (
          <div key={stat.label} className="card px-4 py-3">
            <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">{stat.label}</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{stat.value}</p>
            <p className="text-[11px] text-slate-400">{stat.hint}</p>
          </div>
        ))}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <section className="card p-5">
          <h2 className="text-sm font-semibold text-slate-900">Last six months</h2>
          <p className="text-xs text-slate-500">Invoiced vs collected vs approved spending.</p>

          <div className="mt-4 space-y-3">
            {months.map((month) => (
              <div key={month.key}>
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-medium text-slate-700">{month.label}</span>
                  <span className="tabular-nums">
                    {formatCompactMoney(month.collectedCents, currency)} collected ·{" "}
                    {formatCompactMoney(month.expenseCents, currency)} spent
                  </span>
                </div>
                <div className="mt-1 space-y-1">
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.round((month.invoicedCents / maxValue) * 100)}%` }} />
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.round((month.collectedCents / maxValue) * 100)}%` }} />
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-rose-400" style={{ width: `${Math.round((month.expenseCents / maxValue) * 100)}%` }} />
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-4 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-brand-500" /> Invoiced</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Collected</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-rose-400" /> Spent</span>
          </div>
        </section>

        <section className="card p-5">
          <h2 className="text-sm font-semibold text-slate-900">Where the money goes</h2>
          <p className="text-xs text-slate-500">Expenses by category (pending + approved).</p>
          {expenseByCategory.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No expenses logged yet.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {expenseByCategory.map(([category, cents]) => (
                <li key={category}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">{category}</span>
                    <span className="tabular-nums text-slate-600">{formatMoney(cents, currency)}</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-amber-400" style={{ width: `${Math.round((cents / maxCategory) * 100)}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        {[
          { label: "Open pipeline", value: formatMoney(totals.openDealCents, currency) },
          { label: "Active projects", value: String(totals.activeProjects) },
          { label: "Open tickets", value: String(totals.openTickets) },
        ].map((stat) => (
          <div key={stat.label} className="card flex items-center gap-3 px-4 py-3">
            <TrendingUp className="h-4 w-4 text-brand-500" />
            <div>
              <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">{stat.label}</p>
              <p className="text-base font-semibold text-slate-900">{stat.value}</p>
            </div>
          </div>
        ))}
      </div>

      <section className="card mt-5 p-5">
        <h2 className="text-sm font-semibold text-slate-900">Exports</h2>
        <p className="text-xs text-slate-500">CSV files open in Excel or Google Sheets.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {EXPORTS.map((item) => (
            <Link
              key={item.type}
              href={`/api/export/${item.type}`}
              prefetch={false}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:border-brand-300 hover:text-brand-700"
            >
              <Download className="h-3.5 w-3.5" /> {item.label} · CSV
            </Link>
          ))}
          {EXPORTS.map((item) => (
            <Link
              key={`${item.type}-xlsx`}
              href={`/api/export/${item.type}?format=xlsx`}
              prefetch={false}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/50 px-3 py-1.5 text-sm font-medium text-emerald-700 hover:border-emerald-300"
            >
              <Download className="h-3.5 w-3.5" /> {item.label} · Excel
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
