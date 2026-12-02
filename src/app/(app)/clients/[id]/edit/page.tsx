import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { updateClientAction } from "@/app/actions/clients";
import { ClientForm } from "@/components/ClientForm";
import { PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { customFieldsFor, getClient } from "@/lib/repo";
import { customErrorBanner } from "@/lib/custom-fields";

export const dynamic = "force-dynamic";

export default async function EditClientPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; fields?: string }>;
}) {
  const user = await requirePermission("clients.write");
  const [{ id }, search] = await Promise.all([params, searchParams]);
  const [client, customFields] = await Promise.all([
    getClient(user.id, id),
    customFieldsFor("client"),
  ]);
  if (!client) notFound();
  const banner =
    search.error === "custom" ? customErrorBanner(search.fields) : null;

  return (
    <div className="mx-auto max-w-3xl">
      <Link
        href={`/clients/${client.id}`}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800"
      >
        <ArrowLeft className="h-4 w-4" /> {client.name}
      </Link>
      <PageHeader title="Edit client" subtitle={client.name} />
      {banner ? (
        <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-100 ring-inset">
          {banner}
        </p>
      ) : null}
      <ClientForm
        action={updateClientAction}
        client={client}
        customFields={customFields}
        cancelHref={`/clients/${client.id}`}
      />
    </div>
  );
}
