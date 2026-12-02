import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Mail,
  Pencil,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  deleteInvoiceAction,
  setInvoiceStatusAction,
} from "@/app/actions/invoices";
import { ConfirmForm } from "@/components/forms";
import { PrintButton } from "@/components/PrintButton";
import { Badge, PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { getInvoice } from "@/lib/repo";
import {
  formatDate,
  formatMoney,
  invoiceStatus,
  statusTone,
} from "@/lib/utils";

export const dynamic = "force-dynamic";

function StatusAction({
  action,
  invoiceId,
  status,
  label,
  icon,
  className,
}: {
  action: (formData: FormData) => Promise<void>;
  invoiceId: string;
  status: string;
  label: string;
  icon: React.ReactNode;
  className?: string;
}) {
  return (
    <form action={action}>
      <input type="hidden" name="id" value={invoiceId} />
      <input type="hidden" name="status" value={status} />
      <button type="submit" className={className ?? "btn-secondary w-full"}>
        {icon} {label}
      </button>
    </form>
  );
}

export default async function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePermission("invoices.read");
  const { id } = await params;
  const invoice = await getInvoice(user.id, id);
  if (!invoice) notFound();

  const currency = user.currency;
  const items = invoice.items ?? [];

  return (
    <div>
      <Link
        href="/invoices"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800 print:hidden"
      >
        <ArrowLeft className="h-4 w-4" /> Invoices
      </Link>

      <PageHeader
        title={invoice.number}
        subtitle={`Issued ${formatDate(invoice.issueDate)} · due ${formatDate(invoice.dueDate)}`}
        eyebrow={<Badge tone={statusTone(invoiceStatus, invoice.status)} />}
        action={
          <>
            <PrintButton />
            <Link href={`/invoices/${invoice.id}/edit`} className="btn-primary">
              <Pencil className="h-4 w-4" /> Edit
            </Link>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <article className="card p-6 print:border-0 print:shadow-none sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-6">
              <div>
                <p className="text-lg font-semibold text-slate-900">
                  {user.company ?? user.name}
                </p>
                <p className="mt-0.5 text-sm text-slate-500">{user.email}</p>
              </div>
              <div className="text-right">
                <p className="font-mono text-sm font-semibold text-slate-900">
                  {invoice.number}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Issued {formatDate(invoice.issueDate)}
                </p>
                <p className="text-xs text-slate-500">
                  Due {formatDate(invoice.dueDate)}
                </p>
              </div>
            </div>

            <div className="grid gap-6 py-6 sm:grid-cols-2">
              <div>
                <p className="text-[11px] font-semibold tracking-widest text-slate-400 uppercase">
                  Billed to
                </p>
                <Link
                  href={`/clients/${invoice.clientId}`}
                  className="mt-1.5 block text-sm font-semibold text-slate-800 hover:text-brand-700"
                >
                  {invoice.clientName}
                </Link>
                {invoice.clientCompany ? (
                  <p className="text-sm text-slate-500">{invoice.clientCompany}</p>
                ) : null}
              </div>
              <div className="sm:text-right">
                <p className="text-[11px] font-semibold tracking-widest text-slate-400 uppercase">
                  Project
                </p>
                <p className="mt-1.5 text-sm text-slate-700">
                  {invoice.projectName ?? "General services"}
                </p>
              </div>
            </div>

            <table className="w-full">
              <thead>
                <tr className="border-y border-slate-100 text-left text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                  <th className="py-2.5">Description</th>
                  <th className="py-2.5 text-right">Qty</th>
                  <th className="py-2.5 text-right">Rate</th>
                  <th className="py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {items.map((item) => (
                  <tr key={item.id}>
                    <td className="py-3 text-sm text-slate-700">{item.description}</td>
                    <td className="py-3 text-right text-sm tabular-nums text-slate-600">
                      {item.quantity}
                    </td>
                    <td className="py-3 text-right text-sm tabular-nums text-slate-600">
                      {formatMoney(item.unitPriceCents, currency)}
                    </td>
                    <td className="py-3 text-right text-sm font-medium tabular-nums text-slate-800">
                      {formatMoney(
                        Math.round(item.quantity * item.unitPriceCents),
                        currency,
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="mt-6 flex justify-end">
              <dl className="w-full max-w-xs space-y-2 text-sm">
                <div className="flex justify-between text-slate-600">
                  <dt>Subtotal</dt>
                  <dd className="tabular-nums">
                    {formatMoney(invoice.subtotalCents, currency)}
                  </dd>
                </div>
                <div className="flex justify-between text-slate-600">
                  <dt>Tax ({invoice.taxRate}%)</dt>
                  <dd className="tabular-nums">
                    {formatMoney(invoice.taxCents, currency)}
                  </dd>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-semibold text-slate-900">
                  <dt>Total</dt>
                  <dd className="tabular-nums">
                    {formatMoney(invoice.totalCents, currency)}
                  </dd>
                </div>
                {invoice.status === "paid" ? (
                  <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
                    Paid{invoice.paidAt ? ` on ${formatDate(invoice.paidAt)}` : ""}
                  </p>
                ) : null}
              </dl>
            </div>

            {invoice.notes ? (
              <div className="mt-6 border-t border-slate-100 pt-4">
                <p className="text-[11px] font-semibold tracking-widest text-slate-400 uppercase">
                  Notes
                </p>
                <p className="mt-1.5 text-sm whitespace-pre-line text-slate-600">
                  {invoice.notes}
                </p>
              </div>
            ) : null}
          </article>
        </div>

        <aside className="space-y-4 print:hidden">
          <section className="card p-5">
            <h2 className="text-sm font-semibold text-slate-900">Update status</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Move the invoice through your payment flow.
            </p>
            <div className="mt-4 space-y-2">
              {invoice.status !== "paid" ? (
                <StatusAction
                  action={setInvoiceStatusAction}
                  invoiceId={invoice.id}
                  status="paid"
                  label="Mark as paid"
                  icon={<CheckCircle2 className="h-4 w-4" />}
                  className="btn-primary w-full"
                />
              ) : null}
              {invoice.status !== "sent" && invoice.status !== "paid" ? (
                <StatusAction
                  action={setInvoiceStatusAction}
                  invoiceId={invoice.id}
                  status="sent"
                  label="Mark as sent"
                  icon={<Send className="h-4 w-4" />}
                />
              ) : null}
              {invoice.status !== "draft" ? (
                <StatusAction
                  action={setInvoiceStatusAction}
                  invoiceId={invoice.id}
                  status="draft"
                  label="Move back to draft"
                  icon={<XCircle className="h-4 w-4" />}
                />
              ) : null}
              {invoice.clientId ? (
                <Link
                  href={`/clients/${invoice.clientId}`}
                  className="btn-ghost w-full"
                >
                  <Mail className="h-4 w-4" /> Open client
                </Link>
              ) : null}
            </div>
          </section>

          <section className="card p-5">
            <h2 className="text-sm font-semibold text-slate-900">Summary</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">Client</dt>
                <dd className="font-medium text-slate-800">{invoice.clientName}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Items</dt>
                <dd className="text-slate-800">{items.length}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Total</dt>
                <dd className="font-semibold tabular-nums text-slate-900">
                  {formatMoney(invoice.totalCents, currency)}
                </dd>
              </div>
            </dl>
            <ConfirmForm
              action={deleteInvoiceAction}
              message={`Delete invoice ${invoice.number}? This cannot be undone.`}
              className="mt-4 border-t border-slate-100 pt-3"
            >
              <input type="hidden" name="id" value={invoice.id} />
              <button type="submit" className="btn-danger w-full">
                <Trash2 className="h-4 w-4" /> Delete invoice
              </button>
            </ConfirmForm>
          </section>
        </aside>
      </div>
    </div>
  );
}
