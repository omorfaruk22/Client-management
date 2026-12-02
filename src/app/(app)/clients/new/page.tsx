import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { createClientAction } from "@/app/actions/clients";
import { ClientForm } from "@/components/ClientForm";
import { PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function NewClientPage() {
  await requirePermission("clients.write");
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
      <ClientForm action={createClientAction} cancelHref="/clients" />
    </div>
  );
}
