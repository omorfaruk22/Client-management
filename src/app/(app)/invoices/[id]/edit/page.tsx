import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { updateInvoiceAction } from "@/app/actions/invoices";
import { InvoiceForm } from "@/components/InvoiceForm";
import { PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import {
  clientOptions,
  customFieldsFor,
  getInvoice,
  listProjects,
} from "@/lib/repo";
import { customErrorBanner } from "@/lib/custom-fields";
import { todayISO } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function EditInvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; fields?: string }>;
}) {
  const user = await requirePermission("invoices.write");
  const [{ id }, search] = await Promise.all([params, searchParams]);
  const [invoice, clients, projects, customFields] = await Promise.all([
    getInvoice(user.id, id),
    clientOptions(user.id),
    listProjects(user.id),
    customFieldsFor("invoice"),
  ]);
  if (!invoice) notFound();
  const banner =
    search.error === "custom" ? customErrorBanner(search.fields) : null;

  return (
    <div>
      <Link
        href={`/invoices/${invoice.id}`}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800"
      >
        <ArrowLeft className="h-4 w-4" /> {invoice.number}
      </Link>
      <PageHeader title="Edit invoice" subtitle={invoice.number} />
      {banner ? (
        <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-100 ring-inset">
          {banner}
        </p>
      ) : null}
      <InvoiceForm
        action={updateInvoiceAction}
        invoice={invoice}
        clients={clients}
        projects={projects.map((project) => ({
          id: project.id,
          name: project.name,
          clientId: project.clientId,
        }))}
        customFields={customFields}
        defaultNumber={invoice.number}
        defaultIssueDate={invoice.issueDate || todayISO()}
        defaultDueDate={invoice.dueDate}
        currency={user.currency}
        cancelHref={`/invoices/${invoice.id}`}
      />
    </div>
  );
}
