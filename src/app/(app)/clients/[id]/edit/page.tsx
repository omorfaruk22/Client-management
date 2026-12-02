import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { updateClientAction } from "@/app/actions/clients";
import { ClientForm } from "@/components/ClientForm";
import { PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { getClient } from "@/lib/repo";

export const dynamic = "force-dynamic";

export default async function EditClientPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePermission("clients.write");
  const { id } = await params;
  const client = await getClient(user.id, id);
  if (!client) notFound();

  return (
    <div className="mx-auto max-w-3xl">
      <Link
        href={`/clients/${client.id}`}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800"
      >
        <ArrowLeft className="h-4 w-4" /> {client.name}
      </Link>
      <PageHeader title="Edit client" subtitle={client.name} />
      <ClientForm
        action={updateClientAction}
        client={client}
        cancelHref={`/clients/${client.id}`}
      />
    </div>
  );
}
