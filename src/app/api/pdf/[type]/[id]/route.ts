import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { buildSalesPdf } from "@/lib/pdf";
import { getInvoice, getQuotation } from "@/lib/repo";
import type { InvoiceItem, QuotationItem } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ type: string; id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const { type, id } = await params;

  if (type === "invoice") {
    if (!can(user.permissions, "invoices.read")) return new Response("Forbidden", { status: 403 });
    const invoice = await getInvoice(user.id, id);
    if (!invoice) return new Response("Not found", { status: 404 });

    const pdf = await buildSalesPdf({
      kind: "Invoice",
      number: invoice.number,
      status: invoice.status,
      customer: {
        name: invoice.clientName,
        company: invoice.clientCompany ?? null,
      },
      issueLabel: "Issued",
      issueDate: invoice.issueDate,
      dueLabel: "Due",
      dueDate: invoice.dueDate,
      items: (invoice.items ?? []).map((item: InvoiceItem) => ({
        description: item.description,
        quantity: item.quantity,
        unitPriceCents: item.unitPriceCents,
      })),
      subtotalCents: invoice.subtotalCents,
      taxRate: invoice.taxRate,
      taxCents: invoice.taxCents,
      totalCents: invoice.totalCents,
      paidCents: invoice.paidCents,
      balanceCents: invoice.balanceCents,
      notes: invoice.notes,
      currency: user.currency ?? "BDT",
    });

    return new Response(pdf as BodyInit, {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `inline; filename="${invoice.number}.pdf"`,
        "cache-control": "no-store",
      },
    });
  }

  if (type === "quotation") {
    if (!can(user.permissions, "quotations.read")) return new Response("Forbidden", { status: 403 });
    const quotation = await getQuotation(id);
    if (!quotation) return new Response("Not found", { status: 404 });

    const pdf = await buildSalesPdf({
      kind: "Quotation",
      number: quotation.number,
      status: quotation.status,
      customer: {
        name: quotation.clientName,
        company: quotation.clientCompany ?? null,
      },
      issueLabel: "Issued",
      issueDate: quotation.issueDate,
      dueLabel: "Valid until",
      dueDate: quotation.validUntil ?? "-",
      items: (quotation.items ?? []).map((item: QuotationItem) => ({
        description: item.description,
        quantity: item.quantity,
        unitPriceCents: item.unitPriceCents,
      })),
      subtotalCents: quotation.subtotalCents,
      taxRate: quotation.taxRate,
      taxCents: quotation.taxCents,
      totalCents: quotation.totalCents,
      notes: quotation.notes,
      currency: user.currency ?? "BDT",
    });

    return new Response(pdf as BodyInit, {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `inline; filename="${quotation.number}.pdf"`,
        "cache-control": "no-store",
      },
    });
  }

  return new Response("Unknown document type", { status: 404 });
}
