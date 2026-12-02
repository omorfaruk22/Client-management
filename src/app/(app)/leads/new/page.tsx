import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { createLeadAction } from "@/app/actions/leads";
import { LeadForm } from "@/components/LeadForm";
import { PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { listUsers } from "@/lib/repo";

export const dynamic = "force-dynamic";

export default async function NewLeadPage() {
  await requirePermission("leads.write");
  const users = await listUsers();

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/leads" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> Leads
      </Link>
      <PageHeader title="New lead" subtitle="Capture the enquiry while it is fresh — you can qualify it later." />
      <LeadForm action={createLeadAction} owners={users.map((user) => ({ id: user.id, name: user.name }))} />
    </div>
  );
}
