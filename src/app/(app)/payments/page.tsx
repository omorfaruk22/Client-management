import Link from "next/link";
import { Banknote, Receipt } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { listPayments } from "@/lib/repo";
import { formatDate, formatMoney } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function PaymentsPage() {
  const user = await requirePermission("payments.read");
  const payments = await listPayments();

  const received = payments
    .filter((payment) => payment.kind === "payment")
    .reduce((sum, payment) => sum + payment.amountCents, 0);
  const refunded = payments
    .filter((payment) => payment.kind === "refund")
    .reduce((sum, payment) => sum + payment.amountCents, 0);

  return (
    <div>
      <PageHeader
        title="Payments"
        subtitle="Every receipt and refund recorded against an invoice, newest first."
        action={
          <Link href="/invoices" className="btn-secondary">
            <Receipt className="h-4 w-4" /> Go to invoices
          </Link>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {[
          { label: "Received", value: formatMoney(received, user.currency) },
          { label: "Refunded", value: formatMoney(refunded, user.currency) },
          { label: "Net collected", value: formatMoney(received - refunded, user.currency) },
        ].map((stat) => (
          <div key={stat.label} className="card px-4 py-3">
            <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">{stat.label}</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="card overflow-hidden">
        {payments.length === 0 ? (
          <EmptyState
            icon={<Banknote className="h-5 w-5" />}
            title="No payments recorded"
            description="Open an invoice and use “Record payment” to log a receipt or a refund."
            action={<Link href="/invoices" className="btn-primary">Open invoices</Link>}
          />
        ) : (
          <table className="w-full">
            <thead className="table-head">
              <tr>
                <th className="px-5 py-3">Date</th>
                <th className="px-4 py-3">Invoice</th>
                <th className="px-4 py-3">Client</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Reference</th>
                <th className="px-5 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payments.map((payment) => (
                <tr key={payment.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3 text-sm text-slate-600">{formatDate(payment.paidAt)}</td>
                  <td className="px-4 py-3">
                    <Link href={`/invoices/${payment.invoiceId}`} className="text-sm font-medium text-slate-800 hover:text-brand-700">
                      {payment.invoiceNumber}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-600">{payment.clientName}</td>
                  <td className="px-4 py-3 text-sm capitalize text-slate-600">{payment.method}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{payment.reference ?? "—"}</td>
                  <td className={`px-5 py-3 text-right text-sm font-semibold tabular-nums ${payment.kind === "refund" ? "text-rose-600" : "text-emerald-600"}`}>
                    {payment.kind === "refund" ? "−" : "+"}
                    {formatMoney(payment.amountCents, user.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
