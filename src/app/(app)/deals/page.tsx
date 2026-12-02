import Link from "next/link";
import { Pencil, Plus, Sparkles } from "lucide-react";
import { setDealStageAction } from "@/app/actions/deals";
import { AutoForm, InlineSelect, SearchBox } from "@/components/forms";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { listDeals, pipelineSummary } from "@/lib/repo";
import { can } from "@/lib/permissions";
import {
  cn,
  daysUntil,
  dealStageTone,
  formatCompactMoney,
  formatDateShort,
  formatMoney,
  statusTone,
} from "@/lib/utils";
import type { DealWithMeta } from "@/lib/types";

export const dynamic = "force-dynamic";

const OPEN_STAGES = [
  "prospecting",
  "qualification",
  "needs_analysis",
  "proposal",
  "negotiation",
] as const;

const STAGE_OPTIONS = [
  { value: "prospecting", label: "Prospecting" },
  { value: "qualification", label: "Qualification" },
  { value: "needs_analysis", label: "Needs analysis" },
  { value: "proposal", label: "Proposal" },
  { value: "negotiation", label: "Negotiation" },
  { value: "won", label: "Won" },
  { value: "lost", label: "Lost" },
];

export default async function DealsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const user = await requirePermission("deals.read");
  const params = await searchParams;
  const [summary, filtered] = await Promise.all([
    pipelineSummary(),
    listDeals({ search: params.q }),
  ]);
  const canWrite = can(user.permissions, "deals.write");
  const currency = user.currency;

  const deals = params.q ? filtered : summary.deals;
  const openDeals = deals.filter((deal) => !["won", "lost"].includes(deal.stage));
  const closedDeals = deals.filter((deal) => ["won", "lost"].includes(deal.stage));

  const byStage = (stage: string) =>
    openDeals
      .filter((deal) => deal.stage === stage)
      .sort((a, b) => b.valueCents - a.valueCents);

  return (
    <div>
      <PageHeader
        title="Deals"
        subtitle="Every open opportunity, its value and the next step — updated as the conversation moves."
        action={
          canWrite ? (
            <Link href="/deals/new" className="btn-primary">
              <Plus className="h-4 w-4" /> New deal
            </Link>
          ) : null
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Open pipeline", value: formatMoney(summary.pipelineCents, currency), hint: `${summary.openCount} open deals` },
          { label: "Weighted forecast", value: formatMoney(summary.weightedCents, currency), hint: "value × probability" },
          { label: "Won", value: formatMoney(summary.wonCents, currency), hint: `${summary.wonCount} closed won` },
          { label: "Win rate", value: `${summary.conversionRate}%`, hint: `${summary.lostCount} lost` },
        ].map((stat) => (
          <div key={stat.label} className="card px-4 py-3">
            <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">{stat.label}</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{stat.value}</p>
            <p className="text-[11px] text-slate-400">{stat.hint}</p>
          </div>
        ))}
      </div>

      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          {openDeals.length} open · {closedDeals.length} closed
        </p>
        <SearchBox placeholder="Search deals or clients…" className="w-full sm:w-72" />
      </div>

      {deals.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Sparkles className="h-5 w-5" />}
            title={params.q ? "No deals match" : "Your pipeline is empty"}
            description="Add the opportunities you are working so forecasts stay honest."
            action={
              canWrite ? (
                <Link href="/deals/new" className="btn-primary">
                  <Plus className="h-4 w-4" /> Create a deal
                </Link>
              ) : undefined
            }
          />
        </div>
      ) : (
        <>
          <div className="hide-scrollbar -mx-1 flex gap-3 overflow-x-auto px-1 pb-3">
            {OPEN_STAGES.map((stage) => {
              const column = byStage(stage);
              const total = column.reduce((sum, deal) => sum + deal.valueCents, 0);
              return (
                <section key={stage} className="w-[268px] shrink-0 rounded-2xl bg-slate-100/70 p-2.5">
                  <header className="flex items-center justify-between px-1 pb-2">
                    <span className="text-xs font-semibold text-slate-700">
                      {statusTone(dealStageTone, stage).label}
                    </span>
                    <span className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                      {column.length} · {formatCompactMoney(total, currency)}
                    </span>
                  </header>
                  <div className="space-y-2">
                    {column.map((deal) => (
                      <DealCard key={deal.id} deal={deal} currency={currency} canWrite={canWrite} />
                    ))}
                    {column.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-slate-300 px-3 py-6 text-center text-[11px] text-slate-400">
                        Nothing here
                      </p>
                    ) : null}
                  </div>
                </section>
              );
            })}
          </div>

          <section className="mt-5">
            <h2 className="mb-2 px-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">
              Closed recently
            </h2>
            <div className="card overflow-hidden">
              {closedDeals.length === 0 ? (
                <p className="px-5 py-6 text-sm text-slate-500">No closed deals yet.</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {closedDeals.map((deal) => (
                    <li key={deal.id} className="flex items-center justify-between gap-3 px-5 py-3">
                      <div className="min-w-0">
                        <Link href={`/deals/${deal.id}/edit`} className="truncate text-sm font-medium text-slate-800 hover:text-brand-700">
                          {deal.name}
                        </Link>
                        <p className="truncate text-xs text-slate-500">
                          {deal.clientName} · {deal.ownerName ?? "Unassigned"}
                          {deal.lostReason ? ` · ${deal.lostReason}` : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <span className="text-sm font-semibold tabular-nums text-slate-800">
                          {formatMoney(deal.valueCents, currency)}
                        </span>
                        <Badge tone={statusTone(dealStageTone, deal.stage)} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function DealCard({
  deal,
  currency,
  canWrite,
}: {
  deal: DealWithMeta;
  currency: string;
  canWrite: boolean;
}) {
  const days = daysUntil(deal.expectedCloseDate);
  const overdue = days !== null && days < 0;

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="flex items-start justify-between gap-2">
        <Link href={`/deals/${deal.id}/edit`} className="min-w-0 text-sm font-medium text-slate-800 hover:text-brand-700">
          {deal.name}
        </Link>
        <Link href={`/deals/${deal.id}/edit`} className="rounded p-1 text-slate-300 hover:bg-slate-100 hover:text-slate-600" aria-label="Edit deal">
          <Pencil className="h-3.5 w-3.5" />
        </Link>
      </div>
      <p className="mt-0.5 truncate text-[11px] text-slate-500">{deal.clientName}</p>
      <div className="mt-2 flex items-center justify-between">
        <span className="text-sm font-semibold tabular-nums text-slate-900">
          {formatMoney(deal.valueCents, currency)}
        </span>
        <span className={cn("text-[11px] font-medium", overdue ? "text-rose-600" : "text-slate-500")}>
          {deal.expectedCloseDate ? formatDateShort(deal.expectedCloseDate) : "No date"}
        </span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.min(100, Math.max(0, deal.probability))}%` }} />
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="truncate text-[11px] text-slate-500">
          {deal.ownerName ?? "Unassigned"} · {deal.probability}%
        </span>
        {canWrite ? (
          <AutoForm action={setDealStageAction}>
            <input type="hidden" name="id" value={deal.id} />
            <InlineSelect name="stage" defaultValue={deal.stage} options={STAGE_OPTIONS} compact />
          </AutoForm>
        ) : null}
      </div>
    </article>
  );
}
