import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Printer } from "lucide-react";
import {
  convertQuotationAction,
  deleteQuotationAction,
  setQuotationStatusAction,
} from "@/app/actions/billing";
import { FileDown } from "lucide-react";
import { PrintButton } from "@/components/PrintButton";
import { Badge, PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { getQuotation } from "@/lib/repo";
import { can } from "@/lib/permissions";
import { formatDate, formatMoney, statusTone } from "@/lib/utils";

export const dynamic = "force-dynamic";

const TONES = {
  draft: { label: "Draft", className: "bg-slate-100 text-slate-600 ring-slate-200", dot: "bg-slate-400" },
  sent: { label: "Sent", className: "bg-sky-50 text-sky-700 ring-sky-200", dot: "bg-sky-500" },
  accepted: { label: "Accepted", className: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" },
  declined: { label: "Declined", className: "bg-rose-50 text-rose-700 ring-rose-200", dot: "bg-rose-500" },
  expired: { label: "Expired", className: "bg-amber-50 text-amber-700 ring-amber-200", dot: "bg-amber-500" },
};

export default async function QuotationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePermission("quotations.read");
  const { id } = await params;
  const quote = await getQuotation(id);
  if (!quote) notFound();

  const canWrite = can(user.permissions, "quotations.write");
  const canManage = can(user.permissions, "quotations.manage");

  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/quotations" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:no-underline hover:text-slate-800 print:hidden">
        <ArrowLeft className="h-4 w-4" /> Quotations
      </Link>

      <div className="print:hidden">
        <PageHeader
          title={quote.title}
          subtitle={`${quote.number} · ${quote.clientName}${quote.clientCompany ? ` (${quote.clientCompany})` : ""}`}
          action={
            <>
              <PrintButton label="Print" />
              <a
                href={`/api/pdf/quotation/${quote.id}`}
                target="_blank"
                rel="noreferrer"
                className="btn-secondary"
                title="Download a real PDF generated on the server"
              >
                <FileDown className="h-4 w-4" /> PDF
              </a>
              {canWrite && !quote.convertedInvoiceId ? (
                <form action={convertQuotationAction}>
                  <input type="hidden" name="id" value={quote.id} />
                  <button type="submit" className="btn-primary">
                    Convert to invoice <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              ) : null}
            </>
          }
        />
      </div>

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-6 py-5">
          <div>
            <p className="text-xs font-semibold tracking-widest text-slate-400 uppercase">Quotation</p>
            <p className="mt-1 text-lg font-semibold text-slate-900">{quote.number}</p>
            <p className="text-sm text-slate-600">{quote.title}</p>
          </div>
          <div className="text-right text-sm text-slate-600">
            <p className="font-medium text-slate-900">{quote.clientName}</p>
            {quote.clientCompany ? <p className="text-xs">{quote.clientCompany}</p> : null}
            <p className="mt-1 text-xs">Issued {formatDate(quote.issueDate)}</p>
            {quote.validUntil ? <p className="text-xs">Valid until {formatDate(quote.validUntil)}</p> : null}
            <div className="mt-2 flex justify-end">
              <Badge tone={statusTone(TONES, quote.status)} />
            </div>
          </div>
        </div>

        <table className="w-full text-sm">
          <thead className="table-head">
            <tr>
              <th className="px-6 py-2.5">Description</th>
              <th className="px-4 py-2.5 text-right">Qty</th>
              <th className="px-4 py-2.5 text-right">Rate</th>
              <th className="px-6 py-2.5 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {quote.items.map((item, index) => (
              <tr key={index}>
                <td className="px-6 py-3 text-slate-700">{item.description}</td>
                <td className="px-4 py-3 text-right tabular-nums text-slate-600">{item.quantity}</td>
                <td className="px-4 py-3 text-right tabular-nums text-slate-600">
                  {formatMoney(item.unitPriceCents, user.currency)}
                </td>
                <td className="px-6 py-3 text-right font-medium tabular-nums text-slate-800">
                  {formatMoney(Math.round(item.quantity * item.unitPriceCents), user.currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="flex justify-end border-t border-slate-100 px-6 py-4">
          <dl className="w-full max-w-xs space-y-1.5 text-sm">
            <div className="flex justify-between text-slate-600">
              <dt>Subtotal</dt>
              <dd className="tabular-nums">{formatMoney(quote.subtotalCents, user.currency)}</dd>
            </div>
            <div className="flex justify-between text-slate-600">
              <dt>VAT / tax ({quote.taxRate}%)</dt>
              <dd className="tabular-nums">{formatMoney(quote.taxCents, user.currency)}</dd>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-semibold text-slate-900">
              <dt>Total</dt>
              <dd className="tabular-nums">{formatMoney(quote.totalCents, user.currency)}</dd>
            </div>
          </dl>
        </div>

        {quote.notes ? (
          <div className="border-t border-slate-100 bg-slate-50/60 px-6 py-4 text-sm whitespace-pre-line text-slate-600">
            {quote.notes}
          </div>
        ) : null}
      </section>

      <div className="mt-4 flex flex-wrap items-center gap-2 print:hidden">
        {canWrite ? (
          <form action={setQuotationStatusAction} className="flex items-center gap-2">
            <input type="hidden" name="id" value={quote.id} />
            <select name="status" defaultValue={quote.status} className="input w-auto">
              <option value="draft">Draft</option>
              <option value="sent">Sent</option>
              <option value="accepted">Accepted</option>
              <option value="declined">Declined</option>
              <option value="expired">Expired</option>
            </select>
            <button type="submit" className="btn-secondary">Update status</button>
          </form>
        ) : null}

        {quote.convertedInvoiceId ? (
          <Link href={`/invoices/${quote.convertedInvoiceId}`} className="btn-secondary">
            View invoice
          </Link>
        ) : null}

        {canManage ? (
          <form action={deleteQuotationAction} className="ml-auto">
            <input type="hidden" name="id" value={quote.id} />
            <button type="submit" className="rounded-xl border border-rose-200 px-3 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50">
              Delete quotation
            </button>
          </form>
        ) : null}
      </div>
    </div>
  );
}
