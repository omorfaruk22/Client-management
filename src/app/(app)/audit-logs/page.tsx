import Link from "next/link";
import { ScrollText } from "lucide-react";
import { SearchBox } from "@/components/forms";
import { EmptyState, PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { listAuditLogs } from "@/lib/repo";
import { MODULES } from "@/lib/permissions";
import { cn, relativeTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

const ACTION_TONE: Record<string, string> = {
  create: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  update: "bg-sky-50 text-sky-700 ring-sky-200",
  delete: "bg-rose-50 text-rose-700 ring-rose-200",
  status: "bg-amber-50 text-amber-700 ring-amber-200",
  stage: "bg-amber-50 text-amber-700 ring-amber-200",
  convert: "bg-violet-50 text-violet-700 ring-violet-200",
  login: "bg-slate-100 text-slate-600 ring-slate-200",
  register: "bg-slate-100 text-slate-600 ring-slate-200",
  role: "bg-violet-50 text-violet-700 ring-violet-200",
};

export default async function AuditLogsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; module?: string }>;
}) {
  await requirePermission("audit.read");
  const params = await searchParams;
  const logs = await listAuditLogs({ search: params.q, module: params.module });

  const modules = [
    { key: "", label: "All activity" },
    ...MODULES.map((module) => ({ key: module.key, label: module.label })),
    { key: "auth", label: "Sign-ins" },
  ];

  return (
    <div>
      <PageHeader
        title="Audit log"
        subtitle="An append-only record of who changed what — used for accountability, not editing."
      />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="hide-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1">
          {modules.map((module) => {
            const active = (params.module ?? "") === module.key;
            const search = new URLSearchParams();
            if (params.q) search.set("q", params.q);
            if (module.key) search.set("module", module.key);
            const query = search.toString();
            return (
              <Link
                key={module.label}
                href={query ? `/audit-logs?${query}` : "/audit-logs"}
                className={cn(
                  "shrink-0 rounded-xl px-3 py-1.5 text-sm font-medium transition",
                  active ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100",
                )}
              >
                {module.label}
              </Link>
            );
          })}
        </div>
        <SearchBox placeholder="Search actions or people…" className="lg:w-72" />
      </div>

      <div className="card overflow-hidden">
        {logs.length === 0 ? (
          <EmptyState
            icon={<ScrollText className="h-5 w-5" />}
            title="No audit entries yet"
            description="Create or update something and it will show up here with a timestamp."
          />
        ) : (
          <ul className="divide-y divide-slate-100">
            {logs.map((log) => (
              <li key={log.id} className="flex flex-wrap items-start gap-3 px-5 py-3">
                <span
                  className={cn(
                    "mt-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase ring-1",
                    ACTION_TONE[log.action] ?? "bg-slate-100 text-slate-600 ring-slate-200",
                  )}
                >
                  {log.action}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-slate-800">{log.message}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {log.userName} · {log.module}
                    {log.recordId ? ` · ${log.recordId.slice(0, 8)}` : ""}
                  </p>
                </div>
                <time className="shrink-0 text-xs text-slate-400" dateTime={log.createdAt}>
                  {relativeTime(log.createdAt)}
                </time>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="mt-3 text-xs text-slate-400">
        Showing the {logs.length} most recent entries (max 300).
      </p>
    </div>
  );
}
