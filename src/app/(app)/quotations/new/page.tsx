import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createQuotationAction } from "@/app/actions/billing";
import { SubmitButton } from "@/components/forms";
import { LineItemsEditor } from "@/components/LineItemsEditor";
import { PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { clientOptions } from "@/lib/repo";
import { addDaysISO, todayISO } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function NewQuotationPage() {
  const user = await requirePermission("quotations.write");
  const clients = await clientOptions(user.id);
  if (clients.length === 0) redirect("/clients/new?from=quotation");

  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/quotations" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> Quotations
      </Link>
      <PageHeader title="New quotation" subtitle="Price the work, set an expiry and send it out." />

      <form action={createQuotationAction} className="space-y-5">
        <section className="card p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="clientId">Client *</label>
              <select id="clientId" name="clientId" required className="input">
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name}{client.company ? ` — ${client.company}` : ""}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="title">Title *</label>
              <input id="title" name="title" required className="input" placeholder="Website redesign — phase 1" />
            </div>
            <div>
              <label className="label" htmlFor="validUntil">Valid until</label>
              <input id="validUntil" name="validUntil" type="date" defaultValue={addDaysISO(14)} className="input" />
            </div>
            <div>
              <label className="label" htmlFor="status">Status</label>
              <select id="status" name="status" defaultValue="draft" className="input">
                <option value="draft">Draft</option>
                <option value="sent">Sent</option>
              </select>
            </div>
          </div>
        </section>

        <section className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Line items</h2>
            <span className="text-xs text-slate-400">Prices are tax-exclusive · {todayISO()}</span>
          </div>
          <LineItemsEditor currency={user.currency} taxRate={5} />
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="taxRate">Tax rate (%)</label>
              <input id="taxRate" name="taxRate" type="number" min="0" max="100" step="0.5" defaultValue="5" className="input" />
            </div>
          </div>
          <div className="mt-4">
            <label className="label" htmlFor="notes">Notes / terms</label>
            <textarea id="notes" name="notes" rows={3} className="input resize-y" placeholder="Payment terms, exclusions, next steps…" />
          </div>
        </section>

        <div className="flex items-center justify-end gap-2">
          <Link href="/quotations" className="btn-secondary">Cancel</Link>
          <SubmitButton>Create quotation</SubmitButton>
        </div>
      </form>
    </div>
  );
}
