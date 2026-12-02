import Link from "next/link";
import { ArrowLeft, Users } from "lucide-react";
import { createInvoiceAction } from "@/app/actions/invoices";
import { InvoiceForm } from "@/components/InvoiceForm";
import { EmptyState, PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import {
  clientOptions,
  customFieldsFor,
  listProjects,
  nextInvoiceNumber,
} from "@/lib/repo";
import { customErrorBanner } from "@/lib/custom-fields";
import { addDaysISO, todayISO } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function NewInvoicePage({
  searchParams,
}: {
  searchParams: Promise<{
    clientId?: string;
    projectId?: string;
    error?: string;
    fields?: string;
  }>;
}) {
  const user = await requirePermission("invoices.write");
  const [clients, projects, number, params, customFields] = await Promise.all([
    clientOptions(user.id),
    listProjects(user.id),
    nextInvoiceNumber(user.id),
    searchParams,
    customFieldsFor("invoice"),
  ]);
  const banner =
    params.error === "custom" ? customErrorBanner(params.fields) : null;

  return (
    <div>
      <Link
        href="/invoices"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800"
      >
        <ArrowLeft className="h-4 w-4" /> Invoices
      </Link>
      <PageHeader
        title="New invoice"
        subtitle="Pick a client, add line items and send it out."
      />
      {banner ? (
        <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-100 ring-inset">
          {banner}
        </p>
      ) : null}

      {clients.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title="No clients to bill yet"
            description="Invoices are addressed to a client. Add one first."
            action={
              <Link href="/clients/new" className="btn-primary">
                Add a client
              </Link>
            }
          />
        </div>
      ) : (
        <InvoiceForm
          action={createInvoiceAction}
          clients={clients}
          projects={projects.map((project) => ({
            id: project.id,
            name: project.name,
            clientId: project.clientId,
          }))}
          customFields={customFields}
          defaultNumber={number}
          defaultClientId={params.clientId}
          defaultProjectId={params.projectId}
          defaultIssueDate={todayISO()}
          defaultDueDate={addDaysISO(14)}
          currency={user.currency}
          cancelHref="/invoices"
        />
      )}
    </div>
  );
}
