import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { createDealAction } from "@/app/actions/deals";
import { DealForm } from "@/components/DealForm";
import { PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { clientOptions, listUsers } from "@/lib/repo";

export const dynamic = "force-dynamic";

export default async function NewDealPage() {
  const user = await requirePermission("deals.write");
  const [clients, users] = await Promise.all([clientOptions(user.id), listUsers()]);

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/deals" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> Deals
      </Link>
      <PageHeader title="New deal" subtitle="Track value, probability and the next step for every opportunity." />
      <DealForm
        action={createDealAction}
        clients={clients}
        owners={users.map((user) => ({ id: user.id, name: user.name }))}
      />
    </div>
  );
}
