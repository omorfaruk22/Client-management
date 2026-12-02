"use client";

import Link from "next/link";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { SubmitButton } from "@/components/forms";
import { centsToInput, formatMoney, invoiceStatus } from "@/lib/utils";
import type { InvoiceWithMeta } from "@/lib/types";
import type { CustomFieldDef } from "@/lib/custom-fields";
import { CustomFieldsForm } from "@/components/CustomFields";

type Row = {
  key: string;
  description: string;
  quantity: string;
  price: string;
};

const newRow = (): Row => ({
  key: Math.random().toString(36).slice(2),
  description: "",
  quantity: "1",
  price: "",
});

export function InvoiceForm({
  action,
  clients,
  projects,
  invoice,
  defaultNumber,
  defaultClientId,
  defaultProjectId,
  defaultIssueDate,
  defaultDueDate,
  currency,
  cancelHref,
  customFields = [],
}: {
  action: (formData: FormData) => Promise<void>;
  clients: Array<{ id: string; name: string; company: string | null }>;
  projects: Array<{ id: string; name: string; clientId: string }>;
  invoice?: InvoiceWithMeta | null;
  defaultNumber: string;
  defaultClientId?: string;
  defaultProjectId?: string;
  defaultIssueDate: string;
  defaultDueDate: string;
  currency: string;
  cancelHref: string;
  customFields?: CustomFieldDef[];
}) {
  const [clientId, setClientId] = useState(
    invoice?.clientId ?? defaultClientId ?? clients[0]?.id ?? "",
  );
  const [items, setItems] = useState<Row[]>(
    invoice?.items?.length
      ? invoice.items.map((item) => ({
          key: item.id,
          description: item.description,
          quantity: String(item.quantity),
          price: centsToInput(item.unitPriceCents),
        }))
      : [newRow()],
  );
  const [taxRate, setTaxRate] = useState(String(invoice?.taxRate ?? 0));

  const subtotalCents = items.reduce((sum, item) => {
    const quantity = Number.parseFloat(item.quantity) || 0;
    const price = Math.round((Number.parseFloat(item.price) || 0) * 100);
    return sum + Math.round(quantity * price);
  }, 0);
  const taxCents = Math.round(
    (subtotalCents * (Number.parseFloat(taxRate) || 0)) / 100,
  );
  const totalCents = subtotalCents + taxCents;

  const clientProjects = projects.filter((project) => project.clientId === clientId);

  const update = (key: string, patch: Partial<Row>) =>
    setItems((rows) =>
      rows.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );

  return (
    <form action={action} className="space-y-4">
      {invoice ? <input type="hidden" name="id" value={invoice.id} /> : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <section className="card p-5">
            <h2 className="text-sm font-semibold text-slate-900">Bill to</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="clientId">
                  Client *
                </label>
                <select
                  id="clientId"
                  name="clientId"
                  required
                  value={clientId}
                  onChange={(event) => setClientId(event.target.value)}
                  className="input"
                >
                  {clients.map((client) => (
                    <option key={client.id} value={client.id}>
                      {client.name}
                      {client.company ? ` — ${client.company}` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="projectId">
                  Project
                </label>
                <select
                  id="projectId"
                  name="projectId"
                  defaultValue={invoice?.projectId ?? defaultProjectId ?? ""}
                  className="input"
                >
                  <option value="">No project</option>
                  {clientProjects.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          <section className="card overflow-hidden">
            <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Line items</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Describe the work; totals are calculated as you type.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setItems((rows) => [...rows, newRow()])}
                className="btn-secondary py-1.5 text-xs"
              >
                <Plus className="h-3.5 w-3.5" /> Add item
              </button>
            </header>

            <div className="divide-y divide-slate-100">
              {items.map((row) => {
                const quantity = Number.parseFloat(row.quantity) || 0;
                const priceCents = Math.round(
                  (Number.parseFloat(row.price) || 0) * 100,
                );
                return (
                  <div key={row.key} className="grid gap-2 p-4 sm:grid-cols-12">
                    <div className="sm:col-span-6">
                      <label className="label sm:hidden">Description</label>
                      <input
                        name="itemDescription"
                        value={row.description}
                        onChange={(event) =>
                          update(row.key, { description: event.target.value })
                        }
                        placeholder="e.g. Storefront design & build"
                        className="input"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="label sm:hidden">Qty</label>
                      <input
                        name="itemQuantity"
                        type="number"
                        min="0"
                        step="0.25"
                        value={row.quantity}
                        onChange={(event) =>
                          update(row.key, { quantity: event.target.value })
                        }
                        className="input text-right"
                        placeholder="1"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="label sm:hidden">Unit price</label>
                      <input
                        name="itemPrice"
                        type="number"
                        min="0"
                        step="0.01"
                        value={row.price}
                        onChange={(event) =>
                          update(row.key, { price: event.target.value })
                        }
                        className="input text-right"
                        placeholder="0.00"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 sm:col-span-2">
                      <span className="text-sm font-medium tabular-nums text-slate-700">
                        {formatMoney(Math.round(quantity * priceCents), currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setItems((rows) =>
                            rows.length === 1
                              ? [newRow()]
                              : rows.filter((item) => item.key !== row.key),
                          )
                        }
                        className="rounded p-1.5 text-slate-300 transition hover:bg-rose-50 hover:text-rose-500"
                        aria-label="Remove item"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="card p-5">
            <h2 className="text-sm font-semibold text-slate-900">Notes</h2>
            <textarea
              name="notes"
              rows={3}
              defaultValue={invoice?.notes ?? ""}
              className="input mt-3 resize-y"
              placeholder="Payment terms, thank-you note, bank details…"
            />
          </section>

          <CustomFieldsForm defs={customFields} values={invoice?.custom} />
        </div>

        <div className="space-y-4">
          <section className="card p-5">
            <h2 className="text-sm font-semibold text-slate-900">Invoice details</h2>
            <div className="mt-4 space-y-3">
              <div>
                <label className="label" htmlFor="number">
                  Invoice number
                </label>
                <input
                  id="number"
                  name="number"
                  required
                  defaultValue={invoice?.number ?? defaultNumber}
                  className="input font-mono text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="issueDate">
                    Issued
                  </label>
                  <input
                    id="issueDate"
                    name="issueDate"
                    type="date"
                    defaultValue={invoice?.issueDate ?? defaultIssueDate}
                    className="input"
                  />
                </div>
                <div>
                  <label className="label" htmlFor="dueDate">
                    Due
                  </label>
                  <input
                    id="dueDate"
                    name="dueDate"
                    type="date"
                    defaultValue={invoice?.dueDate ?? defaultDueDate}
                    className="input"
                  />
                </div>
              </div>
              <div>
                <label className="label" htmlFor="status">
                  Status
                </label>
                <select
                  id="status"
                  name="status"
                  defaultValue={invoice?.status ?? "draft"}
                  className="input"
                >
                  {Object.entries(invoiceStatus).map(([value, tone]) => (
                    <option key={value} value={value}>
                      {tone.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="taxRate">
                  Tax / VAT (%)
                </label>
                <input
                  id="taxRate"
                  name="taxRate"
                  type="number"
                  min="0"
                  step="0.5"
                  value={taxRate}
                  onChange={(event) => setTaxRate(event.target.value)}
                  className="input"
                />
              </div>
            </div>
          </section>

          <section className="card overflow-hidden">
            <div className="space-y-2 p-5 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatMoney(subtotalCents, currency)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Tax ({Number.parseFloat(taxRate) || 0}%)</span>
                <span className="tabular-nums">{formatMoney(taxCents, currency)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-3 text-base font-semibold text-slate-900">
                <span>Total</span>
                <span className="tabular-nums">{formatMoney(totalCents, currency)}</span>
              </div>
            </div>
            <div className="flex gap-2 border-t border-slate-100 bg-slate-50/60 p-4">
              <Link href={cancelHref} className="btn-secondary flex-1">
                Cancel
              </Link>
              <SubmitButton className="btn-primary flex-1">
                {invoice ? "Save invoice" : "Create invoice"}
              </SubmitButton>
            </div>
          </section>
        </div>
      </div>
    </form>
  );
}
