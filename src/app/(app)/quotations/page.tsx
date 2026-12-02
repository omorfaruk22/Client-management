import Link from "next/link";
import { FileSignature, Plus } from "lucide-react";
import { setQuotationStatusAction } from "@/app/actions/billing";
import { AutoForm, InlineSelect, SearchBox } from "@/components/forms";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { listQuotations } from "@/lib/repo";
import { can } from "@/lib/permissions";
import { cn, formatDateShort, formatMoney, statusTone } from "@/lib/utils";

export const dynamic = "force-dynamic";

const STATUS_TONE = {
  draft: { label: "Draft", className: "bg-slate-100 text-slate-600 ring-slate-200", dot: "bg-slate-400" },
  sent: { label: "Sent", className: "bg-sky-50 text-sky-700 ring-sky-200", dot: "bg-sky-500" },
  accepted: { label: "Accepted", className: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" },
  declined: { label: "Declined", className: "bg-rose-50 text-rose-700 ring-rose-200", dot: "bg-rose-500" },
  expired: { label: "Expired", className: "bg-amber-50 text-amber-700 ring-amber-200", dot: "bg-amber-500" },
};

const TABS = ["", "draft", "sent", "accepted", "declined", "expired"];

export default async function QuotationsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  const user = await requirePermission("quotations.read");
  const params = await searchParams;
  const [quotes, all] = await Promise.all([
    listQuotations({ status: params.status, search: params.q }),
    listQuotations(),
  ]);
  const canWrite = can(user.permissions, "quotations.write");

  const pipeline = all
    .filter((quote) => ["draft", "sent"].includes(quote.status))
    .reduce((sum, quote) => sum + quote.totalCents, 0);
  const accepted = all.filter((quote) => quote.status === "accepted");
  const acceptedValue = accepted.reduce((sum, quote) => sum + quote.totalCents, 0);

  return (
    <div>
      <PageHeader
        title="Quotations"
        subtitle="Proposals you have sent, what they are worth and whether the client said yes."
        action={
          canWrite ? (
            <Link href="/quotations/new" className="btn-primary">
              <Plus className="h-4 w-4" /> New quotation
            </Link>
          ) : null
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {[
          { label: "Open pipeline", value: formatMoney(pipeline, user.currency) },
          { label: "Accepted", value: formatMoney(acceptedValue, user.currency) },
          { label: "Win rate", value: `${all.length ? Math.round((accepted.length / all.length) * 100) : 0}%` },
        ].map((stat) => (
          <div key={stat.label} className="card px-4 py-3">
            <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">{stat.label}</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="hide-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1">
          {TABS.map((tab) => {
            const active = (params.status ?? "") === tab;
            const query = new URLSearchParams();
            if (params.q) query.set("q", params.q);
            if (tab) query.set("status", tab);
            const qs = query.toString();
            return (
              <Link
                key={tab || "all"}
                href={qs ? `/quotations?${qs}` : "/quotations"}
                className={cn(
                  "shrink-0 rounded-xl px-3 py-1.5 text-sm font-medium capitalize transition",
                  active ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100",
                )}
              >
                {tab || "All"}
              </Link>
            );
          })}
        </div>
        <SearchBox placeholder="Search number, title, client…" className="sm:w-72" />
      </div>

      <div className="card overflow-hidden">
        {quotes.length === 0 ? (
          <EmptyState
            icon={<FileSignature className="h-5 w-5" />}
            title="No quotations here"
            description="Draft a proposal, send it, then convert the accepted ones into invoices."
            action={
              canWrite ? (
                <Link href="/quotations/new" className="btn-primary">
                  <Plus className="h-4 w-4" /> Create quotation
                </Link>
              ) : undefined
            }
          />
        ) : (
          <ul className="divide-y divide-slate-100">
            {quotes.map((quote) => (
              <li key={quote.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5 hover:bg-slate-50/70">
                <div className="min-w-0 flex-1">
                  <Link href={`/quotations/${quote.id}`} className="text-sm font-medium text-slate-800 hover:text-brand-700">
                    {quote.title}
                  </Link>
                  <p className="truncate text-xs text-slate-500">
                    {quote.number} · {quote.clientName}
                    {quote.validUntil ? ` · valid until ${formatDateShort(quote.validUntil)}` : ""}
                  </p>
                </div>
                <span className="text-sm font-semibold tabular-nums text-slate-900">
                  {formatMoney(quote.totalCents, user.currency)}
                </span>
                {canWrite && !["accepted", "declined"].includes(quote.status) ? (
                  <AutoForm action={setQuotationStatusAction}>
                    <input type="hidden" name="id" value={quote.id} />
                    <InlineSelect
                      name="status"
                      defaultValue={quote.status}
                      options={[
                        { value: "draft", label: "Draft" },
                        { value: "sent", label: "Sent" },
                        { value: "accepted", label: "Accepted" },
                        { value: "declined", label: "Declined" },
                        { value: "expired", label: "Expired" },
                      ]}
                    />
                  </AutoForm>
                ) : (
                  <Badge tone={statusTone(STATUS_TONE, quote.status)} />
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
