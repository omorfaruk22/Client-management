import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { deleteDealAction, updateDealAction } from "@/app/actions/deals";
import { DealForm } from "@/components/DealForm";
import { Badge, PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { clientOptions, getDeal, listUsers } from "@/lib/repo";
import { can } from "@/lib/permissions";
import { dealStageTone, formatDate, formatMoney, statusTone } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function EditDealPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePermission("deals.read");
  const { id } = await params;
  const [deal, clients, users] = await Promise.all([
    getDeal(id),
    clientOptions(user.id),
    listUsers(),
  ]);
  if (!deal) notFound();

  const canWrite = can(user.permissions, "deals.write");
  const canManage = can(user.permissions, "deals.manage");

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/deals" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> Deals
      </Link>

      <PageHeader
        title={deal.name}
        subtitle={`${deal.clientName} · ${formatMoney(deal.valueCents, user.currency)} · created ${formatDate(deal.createdAt)}`}
        action={<Badge tone={statusTone(dealStageTone, deal.stage)} />}
      />

      {canWrite ? (
        <DealForm
          action={updateDealAction}
          deal={deal}
          clients={clients}
          owners={users.map((item) => ({ id: item.id, name: item.name }))}
        />
      ) : (
        <section className="card p-5">
          <h2 className="text-sm font-semibold text-slate-900">Deal notes</h2>
          <p className="mt-2 text-sm whitespace-pre-line text-slate-600">
            {deal.notes ?? "No notes recorded."}
          </p>
        </section>
      )}

      {canManage ? (
        <form action={deleteDealAction} className="mt-4">
          <input type="hidden" name="id" value={deal.id} />
          <button type="submit" className="rounded-xl border border-rose-200 px-3 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50">
            Delete deal
          </button>
        </form>
      ) : null}
    </div>
  );
}
