import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { createClientAction } from "@/app/actions/clients";
import { ClientForm } from "@/components/ClientForm";
import { PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { customFieldsFor } from "@/lib/repo";
import { customErrorBanner } from "@/lib/custom-fields";

export const dynamic = "force-dynamic";

export default async function NewClientPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; fields?: string }>;
}) {
  await requirePermission("clients.write");
  const [customFields, params] = await Promise.all([
    customFieldsFor("client"),
    searchParams,
  ]);
  const banner = params.error === "custom" ? customErrorBanner(params.fields) : null;
  return (
    <div className="mx-auto max-w-3xl">
      <Link
        href="/clients"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800"
      >
        <ArrowLeft className="h-4 w-4" /> Clients
      </Link>
      <PageHeader
        title="New client"
        subtitle="Add someone new to your workspace. You can fill in the rest later."
      />
      {banner ? (
        <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-100 ring-inset">
          {banner}
        </p>
      ) : null}
      <ClientForm
        action={createClientAction}
        customFields={customFields}
        cancelHref="/clients"
      />
    </div>
  );
}
