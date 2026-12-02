import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { updateInvoiceAction } from "@/app/actions/invoices";
import { InvoiceForm } from "@/components/InvoiceForm";
import { PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { clientOptions, getInvoice, listProjects } from "@/lib/repo";
import { todayISO } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function EditInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePermission("invoices.write");
  const { id } = await params;
  const [invoice, clients, projects] = await Promise.all([
    getInvoice(user.id, id),
    clientOptions(user.id),
    listProjects(user.id),
  ]);
  if (!invoice) notFound();

  return (
    <div>
      <Link
        href={`/invoices/${invoice.id}`}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800"
      >
        <ArrowLeft className="h-4 w-4" /> {invoice.number}
      </Link>
      <PageHeader title="Edit invoice" subtitle={invoice.number} />
      <InvoiceForm
        action={updateInvoiceAction}
        invoice={invoice}
        clients={clients}
        projects={projects.map((project) => ({
          id: project.id,
          name: project.name,
          clientId: project.clientId,
        }))}
        defaultNumber={invoice.number}
        defaultIssueDate={invoice.issueDate || todayISO()}
        defaultDueDate={invoice.dueDate}
        currency={user.currency}
        cancelHref={`/invoices/${invoice.id}`}
      />
    </div>
  );
}
