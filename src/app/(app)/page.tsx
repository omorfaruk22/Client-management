import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  CheckSquare,
  FileText,
  FolderKanban,
  Plus,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
  Activity as ActivityIcon,
} from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getDashboard, listLeads, pipelineSummary, syncOverdueInvoices } from "@/lib/repo";
import {
  cn,
  formatCompactMoney,
  formatDate,
  formatDateShort,
  formatMoney,
  invoiceStatus,
  projectStatus,
  relativeTime,
  statusTone,
  taskPriority,
  daysUntil,
} from "@/lib/utils";
import {
  Badge,
  EmptyState,
  PageHeader,
  ProgressBar,
  SectionCard,
  StatCard,
} from "@/components/ui";

export const dynamic = "force-dynamic";

const activityIcon: Record<string, typeof Users> = {
  client: Users,
  project: FolderKanban,
  invoice: FileText,
  task: CheckSquare,
};

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const [{ stats, months, upcoming, attentionInvoices, projectsAtRisk, activity }, pipeline, leads] =
    await Promise.all([getDashboard(user.id), pipelineSummary(), listLeads()]);

  // Raises the once-a-day "invoice overdue" notification and the automation hooks.
  await syncOverdueInvoices(user.id);

  const openLeads = leads.filter(
    (lead) => !["converted", "lost"].includes(lead.status),
  );
  const qualifiedLeads = leads.filter((lead) =>
    ["qualified", "proposal", "negotiation"].includes(lead.status),
  ).length;

  const currency = user.currency;
  const maxRevenue = Math.max(...months.map((m) => m.cents), 1);
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const firstName = user.name.split(" ")[0];

  return (
    <div>
      <PageHeader
        title={`${greeting}, ${firstName}`}
        subtitle={new Date().toLocaleDateString("en-GB", {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        })}
        action={
          <>
            <Link href="/clients/new" className="btn-secondary">
              <Plus className="h-4 w-4" /> Client
            </Link>
            <Link href="/invoices/new" className="btn-primary">
              <FileText className="h-4 w-4" /> New invoice
            </Link>
          </>
        }
      />

      {params.denied ? (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Your role does not include permission for that action. Ask an admin to update it
          under <Link href="/roles" className="font-semibold underline">Roles</Link>.
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Clients"
          value={String(stats.totalClients)}
          hint={`${stats.activeClients} active`}
          icon={<Users className="h-5 w-5" />}
          href="/clients"
        />
        <StatCard
          label="Active projects"
          value={String(stats.activeProjects)}
          hint="Planning, in progress or review"
          icon={<FolderKanban className="h-5 w-5" />}
          href="/projects"
          tone="sky"
        />
        <StatCard
          label="Open tasks"
          value={String(stats.openTasks)}
          hint={
            stats.overdueTasks > 0
              ? `${stats.overdueTasks} overdue`
              : "Nothing overdue — nice"
          }
          icon={<CheckSquare className="h-5 w-5" />}
          href="/tasks"
          tone={stats.overdueTasks > 0 ? "rose" : "emerald"}
        />
        <StatCard
          label="Outstanding"
          value={formatCompactMoney(stats.outstandingCents, currency)}
          hint={`${formatCompactMoney(stats.paidCents, currency)} collected`}
          icon={<Wallet className="h-5 w-5" />}
          href="/invoices"
          tone="amber"
        />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Open leads"
          value={String(openLeads.length)}
          hint={`${qualifiedLeads} qualified or further`}
          icon={<TrendingUp className="h-5 w-5" />}
          href="/leads"
          tone="sky"
        />
        <StatCard
          label="Pipeline"
          value={formatCompactMoney(pipeline.pipelineCents, currency)}
          hint={`${pipeline.openCount} open deals`}
          icon={<Sparkles className="h-5 w-5" />}
          href="/deals"
        />
        <StatCard
          label="Weighted forecast"
          value={formatCompactMoney(pipeline.weightedCents, currency)}
          hint="Value × probability"
          icon={<Wallet className="h-5 w-5" />}
          href="/deals"
          tone="brand"
        />
        <StatCard
          label="Win rate"
          value={`${pipeline.conversionRate}%`}
          hint={`${pipeline.wonCount} won · ${pipeline.lostCount} lost`}
          icon={<ArrowUpRight className="h-5 w-5" />}
          href="/deals"
          tone="emerald"
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <SectionCard
            title="Revenue collected"
            description="Paid invoices over the last 6 months"
            action={
              <Link
                href="/invoices?status=paid"
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700"
              >
                View invoices <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            }
          >
            <div className="px-5 pt-6 pb-5">
              <div className="flex h-40 items-end gap-3 sm:gap-6">
                {months.map((month, index) => {
                  const height = Math.max(
                    month.cents > 0 ? 8 : 2,
                    Math.round((month.cents / maxRevenue) * 100),
                  );
                  const isLast = index === months.length - 1;
                  return (
                    <div
                      key={month.key}
                      className="group flex flex-1 flex-col items-center justify-end gap-2"
                      title={formatMoney(month.cents, currency)}
                    >
                      <span className="text-[11px] font-medium text-slate-500 opacity-0 transition group-hover:opacity-100">
                        {formatCompactMoney(month.cents, currency)}
                      </span>
                      <div
                        className={cn(
                          "w-full rounded-t-lg transition-all",
                          isLast
                            ? "bg-gradient-to-t from-brand-600 to-brand-400"
                            : "bg-brand-100 group-hover:bg-brand-200",
                        )}
                        style={{ height: `${height}%` }}
                      />
                      <span className="text-[11px] font-medium text-slate-500">
                        {month.label}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-brand-500" />
                  {formatMoney(stats.paidCents, currency)} collected in total
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-amber-400" />
                  {stats.draftCount} draft invoice
                  {stats.draftCount === 1 ? "" : "s"} to finish
                </span>
              </div>
            </div>
          </SectionCard>

          <SectionCard
            title="Invoices needing a nudge"
            description="Sent or overdue — chase these first"
            action={
              <Link
                href="/invoices"
                className="text-xs font-semibold text-brand-600 hover:text-brand-700"
              >
                All invoices
              </Link>
            }
          >
            {attentionInvoices.length === 0 ? (
              <EmptyState
                icon={<FileText className="h-5 w-5" />}
                title="No unpaid invoices"
                description="Every invoice you sent has been settled. Time for a coffee."
              />
            ) : (
              <ul className="divide-y divide-slate-100">
                {attentionInvoices.map((invoice) => (
                  <li key={invoice.id}>
                    <Link
                      href={`/invoices/${invoice.id}`}
                      className="flex items-center gap-3 px-5 py-3 transition hover:bg-slate-50"
                    >
                      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                        <FileText className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-800">
                          {invoice.clientName}
                        </p>
                        <p className="text-xs text-slate-500">
                          {invoice.number} · due {formatDateShort(invoice.dueDate)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-semibold tabular-nums text-slate-800">
                          {formatMoney(invoice.totalCents, currency)}
                        </p>
                        <Badge
                          tone={statusTone(invoiceStatus, invoice.status)}
                          className="mt-1"
                        />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </div>

        <div className="space-y-4">
          <SectionCard
            title="Coming up"
            description="Your next five tasks"
            action={
              <Link
                href="/tasks"
                className="text-xs font-semibold text-brand-600 hover:text-brand-700"
              >
                All tasks
              </Link>
            }
          >
            {upcoming.length === 0 ? (
              <EmptyState
                icon={<CalendarClock className="h-5 w-5" />}
                title="Nothing scheduled"
                description="Add due dates to your tasks and they will show up here."
              />
            ) : (
              <ul className="divide-y divide-slate-100">
                {upcoming.map((task) => {
                  const days = daysUntil(task.dueDate);
                  const late = days !== null && days < 0;
                  return (
                    <li
                      key={task.id}
                      className="flex items-start gap-3 px-5 py-3"
                    >
                      <span
                        className={cn(
                          "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                          late
                            ? "bg-rose-500"
                            : task.priority === "high"
                              ? "bg-amber-500"
                              : "bg-slate-300",
                        )}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-800">
                          {task.title}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {task.clientName ?? "Internal"} ·{" "}
                          <span className={late ? "font-medium text-rose-600" : ""}>
                            {late
                              ? `${Math.abs(days!)}d overdue`
                              : days === 0
                                ? "due today"
                                : `in ${days}d`}
                          </span>
                        </p>
                      </div>
                      <Badge tone={statusTone(taskPriority, task.priority)} />
                    </li>
                  );
                })}
              </ul>
            )}
          </SectionCard>

          <SectionCard title="Recent activity">
            {activity.length === 0 ? (
              <EmptyState
                icon={<ActivityIcon className="h-5 w-5" />}
                title="No activity yet"
                description="Actions you take will be logged here."
              />
            ) : (
              <ul className="space-y-3 px-5 py-4">
                {activity.map((item) => {
                  const Icon = activityIcon[item.entityType] ?? ActivityIcon;
                  return (
                    <li key={item.id} className="flex gap-3">
                      <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm leading-snug text-slate-700">
                          {item.message}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {relativeTime(item.createdAt)}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </SectionCard>
        </div>
      </div>

      {projectsAtRisk.length > 0 ? (
        <div className="mt-4">
          <SectionCard
            title="Projects past their deadline"
            description="Still open — worth a status check"
          >
            <div className="grid gap-3 p-4 sm:grid-cols-2">
              {projectsAtRisk.map((project) => (
                <Link
                  key={project.id}
                  href={`/projects/${project.id}`}
                  className="flex items-center gap-3 rounded-xl border border-rose-100 bg-rose-50/50 p-3.5 transition hover:border-rose-200"
                >
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white text-rose-500 shadow-sm">
                    <AlertTriangle className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-800">
                      {project.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {project.clientName} · due {formatDate(project.dueDate)}
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-rose-400" />
                </Link>
              ))}
            </div>
          </SectionCard>
        </div>
      ) : null}
    </div>
  );
}
