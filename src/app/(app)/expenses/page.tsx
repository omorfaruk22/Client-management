import Link from "next/link";
import { Plus, Wallet } from "lucide-react";
import {
  createExpenseAction,
  deleteExpenseAction,
  setExpenseStatusAction,
} from "@/app/actions/billing";
import { SubmitButton } from "@/components/forms";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { listExpenses } from "@/lib/repo";
import { can } from "@/lib/permissions";
import { cn, formatDate, formatMoney, todayISO } from "@/lib/utils";

export const dynamic = "force-dynamic";

const CATEGORIES = ["Software", "Travel", "Marketing", "Equipment", "Office", "Salary", "Other"];

const STATUS_TONE = {
  pending: { label: "Pending", className: "bg-amber-50 text-amber-700 ring-amber-200", dot: "bg-amber-500" },
  approved: { label: "Approved", className: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" },
  rejected: { label: "Rejected", className: "bg-rose-50 text-rose-700 ring-rose-200", dot: "bg-rose-500" },
};

export default async function ExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; error?: string; saved?: string }>;
}) {
  const user = await requirePermission("expenses.read");
  const params = await searchParams;
  const expenses = await listExpenses({ status: params.status });
  const canWrite = can(user.permissions, "expenses.write");
  const canApprove = can(user.permissions, "expenses.manage");

  const all = await listExpenses();
  const pendingTotal = all.filter((expense) => expense.status === "pending").reduce((sum, expense) => sum + expense.amountCents, 0);
  const approvedTotal = all.filter((expense) => expense.status === "approved").reduce((sum, expense) => sum + expense.amountCents, 0);

  return (
    <div>
      <PageHeader
        title="Expenses"
        subtitle="Spending with a paper trail: every claim is approved or rejected by someone accountable."
      />

      {params.error ? (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          Add a description and an amount greater than zero.
        </div>
      ) : null}
      {params.saved ? (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          Expense logged — it is waiting for approval.
        </div>
      ) : null}

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {[
          { label: "Awaiting approval", value: formatMoney(pendingTotal, user.currency) },
          { label: "Approved", value: formatMoney(approvedTotal, user.currency) },
          { label: "Claims logged", value: String(all.length) },
        ].map((stat) => (
          <div key={stat.label} className="card px-4 py-3">
            <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">{stat.label}</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="mb-4 flex gap-1">
        {["", "pending", "approved", "rejected"].map((tab) => {
          const active = (params.status ?? "") === tab;
          return (
            <Link
              key={tab || "all"}
              href={tab ? `/expenses?status=${tab}` : "/expenses"}
              className={cn(
                "rounded-xl px-3 py-1.5 text-sm font-medium capitalize transition",
                active ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100",
              )}
            >
              {tab || "All"}
            </Link>
          );
        })}
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
        <div className="card overflow-hidden">
          {expenses.length === 0 ? (
            <EmptyState
              icon={<Wallet className="h-5 w-5" />}
              title="No expenses here"
              description="Log software bills, travel and ad spend so profit stays honest."
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {expenses.map((expense) => (
                <li key={expense.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-800">{expense.description}</p>
                    <p className="truncate text-xs text-slate-500">
                      {expense.category}
                      {expense.vendor ? ` · ${expense.vendor}` : ""} · {formatDate(expense.spentAt)}
                    </p>
                  </div>
                  <span className="text-sm font-semibold tabular-nums text-slate-900">
                    {formatMoney(expense.amountCents, user.currency)}
                  </span>
                  <Badge tone={STATUS_TONE[expense.status]} />
                  {canApprove && expense.status === "pending" ? (
                    <div className="flex items-center gap-1">
                      <form action={setExpenseStatusAction}>
                        <input type="hidden" name="id" value={expense.id} />
                        <input type="hidden" name="status" value="approved" />
                        <button type="submit" className="rounded-lg bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100">
                          Approve
                        </button>
                      </form>
                      <form action={setExpenseStatusAction}>
                        <input type="hidden" name="id" value={expense.id} />
                        <input type="hidden" name="status" value="rejected" />
                        <button type="submit" className="rounded-lg bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100">
                          Reject
                        </button>
                      </form>
                    </div>
                  ) : null}
                  {canApprove ? (
                    <form action={deleteExpenseAction}>
                      <input type="hidden" name="id" value={expense.id} />
                      <button type="submit" className="rounded p-1 text-slate-300 hover:bg-rose-50 hover:text-rose-500" aria-label="Delete expense">
                        ×
                      </button>
                    </form>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>

        {canWrite ? (
          <section className="card h-fit p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Plus className="h-4 w-4 text-brand-600" /> Log an expense
            </h2>
            <form action={createExpenseAction} className="mt-4 space-y-3">
              <div>
                <label className="label" htmlFor="description">What was bought?</label>
                <input id="description" name="description" required className="input" placeholder="Figma team seats" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="amount">Amount</label>
                  <input id="amount" name="amount" type="number" min="0" step="0.01" required className="input" placeholder="0.00" />
                </div>
                <div>
                  <label className="label" htmlFor="spentAt">Date</label>
                  <input id="spentAt" name="spentAt" type="date" defaultValue={todayISO()} className="input" />
                </div>
              </div>
              <div>
                <label className="label" htmlFor="category">Category</label>
                <select id="category" name="category" className="input" defaultValue="Software">
                  {CATEGORIES.map((category) => (
                    <option key={category} value={category}>{category}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="vendor">Vendor</label>
                <input id="vendor" name="vendor" className="input" placeholder="Figma" />
              </div>
              <div>
                <label className="label" htmlFor="notes">Notes</label>
                <input id="notes" name="notes" className="input" placeholder="Optional" />
              </div>
              <SubmitButton className="btn-primary w-full justify-center">Submit for approval</SubmitButton>
            </form>
          </section>
        ) : null}
      </div>
    </div>
  );
}
