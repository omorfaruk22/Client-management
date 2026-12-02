"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { formatMoney } from "@/lib/utils";

type Row = { description: string; quantity: string; price: string };

const emptyRow = (): Row => ({ description: "", quantity: "1", price: "" });

export function LineItemsEditor({
  currency = "BDT",
  taxRate = 0,
}: {
  currency?: string;
  taxRate?: number;
}) {
  const [rows, setRows] = useState<Row[]>([emptyRow(), emptyRow()]);

  const update = (index: number, key: keyof Row, value: string) => {
    setRows((current) =>
      current.map((row, position) => (position === index ? { ...row, [key]: value } : row)),
    );
  };

  const subtotal = rows.reduce((sum, row) => {
    const quantity = Number.parseFloat(row.quantity) || 0;
    const price = Math.round((Number.parseFloat(row.price) || 0) * 100);
    return sum + Math.round(quantity * price);
  }, 0);
  const tax = Math.round((subtotal * taxRate) / 100);

  return (
    <div className="space-y-3">
      <datalist id="quotation-item-descriptions" />

      <div className="hidden grid-cols-[1fr_88px_130px_120px_36px] gap-2 px-1 text-[10px] font-semibold tracking-wide text-slate-400 uppercase sm:grid">
        <span>Description</span>
        <span>Qty</span>
        <span>Rate</span>
        <span className="text-right">Amount</span>
        <span />
      </div>

      {rows.map((row, index) => {
        const lineTotal =
          Math.round((Number.parseFloat(row.quantity) || 0) * (Math.round((Number.parseFloat(row.price) || 0) * 100)));
        return (
          <div
            key={index}
            className="grid gap-2 sm:grid-cols-[1fr_88px_130px_120px_36px] sm:items-center"
          >
            <input
              name="itemDescription"
              value={row.description}
              onChange={(event) => update(index, "description", event.target.value)}
              className="input"
              placeholder="Website design & build"
            />
            <input
              name="itemQuantity"
              value={row.quantity}
              onChange={(event) => update(index, "quantity", event.target.value)}
              type="number"
              min="0"
              step="0.5"
              className="input"
            />
            <input
              name="itemPrice"
              value={row.price}
              onChange={(event) => update(index, "price", event.target.value)}
              type="number"
              min="0"
              step="0.01"
              className="input"
              placeholder="0.00"
            />
            <span className="text-right text-sm tabular-nums text-slate-600 sm:pr-1">
              {formatMoney(lineTotal, currency)}
            </span>
            <button
              type="button"
              onClick={() =>
                setRows((current) =>
                  current.length === 1 ? [emptyRow()] : current.filter((_, i) => i !== index),
                )
              }
              className="justify-self-start rounded-lg p-1.5 text-slate-300 hover:bg-rose-50 hover:text-rose-500"
              aria-label="Remove line"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        );
      })}

      <button
        type="button"
        onClick={() => setRows((current) => [...current, emptyRow()])}
        className="btn-secondary"
      >
        <Plus className="h-4 w-4" /> Add line
      </button>

      <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm">
        <div className="flex items-center justify-between text-slate-600">
          <span>Subtotal</span>
          <span className="tabular-nums">{formatMoney(subtotal, currency)}</span>
        </div>
        <div className="mt-1 flex items-center justify-between text-slate-600">
          <span>VAT / tax ({taxRate}%)</span>
          <span className="tabular-nums">{formatMoney(tax, currency)}</span>
        </div>
        <div className="mt-2 flex items-center justify-between border-t border-slate-200 pt-2 font-semibold text-slate-900">
          <span>Total</span>
          <span className="tabular-nums">{formatMoney(subtotal + tax, currency)}</span>
        </div>
      </div>
    </div>
  );
}
