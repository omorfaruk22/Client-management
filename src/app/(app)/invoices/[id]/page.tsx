import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  BellRing,
  CheckCircle2,
  Copy,
  FileDown,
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
import { customFieldsFor, getInvoice, listPayments } from "@/lib/repo";
import { emailInvoiceAction } from "@/app/actions/invoices";
import { CustomFieldsList } from "@/components/CustomFields";
import { recordPaymentAction, deletePaymentAction } from "@/app/actions/billing";
import { duplicateInvoiceAction } from "@/app/actions/invoices";
import { can } from "@/lib/permissions";
import {
  formatDate,
  formatMoney,
  invoiceStatus,
  statusTone,
  todayISO,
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

const MAIL_MESSAGES: Record<string, { tone: "ok" | "bad"; text: string }> = {
  "mail-sent": { tone: "ok", text: "Email delivered — see the outbox for the provider id." },
  "mail-queued": {
    tone: "bad",
    text: "No email provider configured yet, so the message is queued in the outbox.",
  },
  "mail-failed": {
    tone: "bad",
    text: "The provider rejected the message (or there is no address on file) — the outbox has the exact reason.",
  },
};

export default async function InvoiceDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ mail?: string }>;
}) {
  const user = await requirePermission("invoices.read");
  const [{ id }, search] = await Promise.all([params, searchParams]);
  const mailNotice = search.mail ? MAIL_MESSAGES[search.mail] : undefined;
  const invoice = await getInvoice(user.id, id);
  if (!invoice) notFound();

  const currency = user.currency;
  const items = invoice.items ?? [];
  const [payments, customFields] = await Promise.all([
    listPayments({ invoiceId: invoice.id }),
    customFieldsFor("invoice"),
  ]);
  const canPay = can(user.permissions, "payments.write");
  const canManagePayments = can(user.permissions, "payments.manage");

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
            <a
              href={`/api/pdf/invoice/${invoice.id}`}
              target="_blank"
              rel="noreferrer"
              className="btn-secondary"
              title="Download a real PDF generated on the server"
            >
              <FileDown className="h-4 w-4" /> PDF
            </a>
            {can(user.permissions, "invoices.write") ? (
              <form action={emailInvoiceAction}>
                <input type="hidden" name="id" value={invoice.id} />
                <input type="hidden" name="kind" value="invoice" />
                <button
                  type="submit"
                  className="btn-secondary"
                  title="Email this invoice to the client address on file"
                >
                  <Mail className="h-4 w-4" /> Email
                </button>
              </form>
            ) : null}
            {can(user.permissions, "invoices.write") &&
            invoice.balanceCents > 0 &&
            invoice.dueDate < todayISO() ? (
              <form action={emailInvoiceAction}>
                <input type="hidden" name="id" value={invoice.id} />
                <input type="hidden" name="kind" value="reminder" />
                <button
                  type="submit"
                  className="btn-secondary"
                  title="Send a reminder about the outstanding balance"
                >
                  <BellRing className="h-4 w-4" /> Remind
                </button>
              </form>
            ) : null}
            {can(user.permissions, "invoices.write") ? (
              <form action={duplicateInvoiceAction}>
                <input type="hidden" name="id" value={invoice.id} />
                <button type="submit" className="btn-secondary" title="Create a draft copy with a new number">
                  <Copy className="h-4 w-4" /> Repeat
                </button>
              </form>
            ) : null}
            <Link href={`/invoices/${invoice.id}/edit`} className="btn-primary">
              <Pencil className="h-4 w-4" /> Edit
            </Link>
          </>
        }
      />

      {mailNotice ? (
        <p
          className={`mb-4 rounded-xl px-4 py-3 text-sm ring-1 ring-inset ${
            mailNotice.tone === "ok"
              ? "bg-emerald-50 text-emerald-700 ring-emerald-100"
              : "bg-amber-50 text-amber-800 ring-amber-100"
          }`}
        >
          {mailNotice.text}
        </p>
      ) : null}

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
                {invoice.paidCents > 0 ? (
                  <div className="flex justify-between text-emerald-700">
                    <dt>Received</dt>
                    <dd className="tabular-nums">
                      −{formatMoney(invoice.paidCents, currency)}
                    </dd>
                  </div>
                ) : null}
                <div className="flex justify-between border-t border-slate-200 pt-2 font-semibold text-slate-900">
                  <dt>Balance due</dt>
                  <dd className="tabular-nums">
                    {formatMoney(invoice.balanceCents, currency)}
                  </dd>
                </div>
                {invoice.balanceCents === 0 && invoice.totalCents > 0 ? (
                  <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
                    Settled{invoice.paidAt ? ` on ${formatDate(invoice.paidAt)}` : ""}
                  </p>
                ) : invoice.paidCents > 0 ? (
                  <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-700">
                    Partially paid — {formatMoney(invoice.balanceCents, currency)} still due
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

            {customFields.length > 0 ? (
              <div className="mt-6 border-t border-slate-100 pt-4">
                <CustomFieldsList defs={customFields} values={invoice.custom} />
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

      <section className="card mt-4 p-5 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Payments</h2>
            <p className="text-xs text-slate-500">
              {payments.length === 0
                ? "No money recorded against this invoice yet."
                : `${formatMoney(invoice.paidCents, currency)} received of ${formatMoney(invoice.totalCents, currency)}`}
            </p>
          </div>
          <Link href="/payments" className="text-xs font-semibold text-brand-600 hover:text-brand-700">
            All payments
          </Link>
        </div>

        {payments.length > 0 ? (
          <ul className="mt-3 divide-y divide-slate-100">
            {payments.map((payment) => (
              <li key={payment.id} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
                <span className="text-slate-600">{formatDate(payment.paidAt)}</span>
                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium capitalize text-slate-600">
                  {payment.method}
                </span>
                {payment.reference ? (
                  <span className="text-xs text-slate-400">{payment.reference}</span>
                ) : null}
                <span
                  className={`ml-auto font-semibold tabular-nums ${
                    payment.kind === "refund" ? "text-rose-600" : "text-emerald-600"
                  }`}
                >
                  {payment.kind === "refund" ? "−" : "+"}
                  {formatMoney(payment.amountCents, currency)}
                </span>
                {canManagePayments ? (
                  <form action={deletePaymentAction}>
                    <input type="hidden" name="id" value={payment.id} />
                    <input type="hidden" name="invoiceId" value={invoice.id} />
                    <button type="submit" className="rounded p-1 text-slate-300 hover:bg-rose-50 hover:text-rose-500" aria-label="Remove payment">
                      ×
                    </button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}

        {canPay ? (
          <form action={recordPaymentAction} className="mt-4 grid gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:grid-cols-2 lg:grid-cols-6">
            <input type="hidden" name="invoiceId" value={invoice.id} />
            <div className="lg:col-span-1">
              <label className="label" htmlFor="amount">Amount</label>
              <input
                id="amount"
                name="amount"
                type="number"
                min="0"
                step="0.01"
                required
                defaultValue={(invoice.balanceCents / 100 || invoice.totalCents / 100).toFixed(2)}
                className="input"
              />
            </div>
            <div>
              <label className="label" htmlFor="kind">Type</label>
              <select id="kind" name="kind" className="input" defaultValue="payment">
                <option value="payment">Payment</option>
                <option value="refund">Refund</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="method">Method</label>
              <select id="method" name="method" className="input" defaultValue="bank">
                <option value="bank">Bank transfer</option>
                <option value="cash">Cash</option>
                <option value="bkash">bKash</option>
                <option value="card">Card</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="reference">Reference</label>
              <input id="reference" name="reference" className="input" placeholder="Txn ID" />
            </div>
            <div>
              <label className="label" htmlFor="paidAt">Date</label>
              <input id="paidAt" name="paidAt" type="date" className="input" />
            </div>
            <div className="flex items-end">
              <button type="submit" className="btn-primary w-full justify-center">
                Record
              </button>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600 lg:col-span-6">
              <input
                type="checkbox"
                name="emailReceipt"
                className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
              Email a receipt to the client after recording
            </label>
          </form>
        ) : null}
      </section>
    </div>
  );
}
