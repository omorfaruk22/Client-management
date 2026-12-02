import Link from "next/link";
import { CalendarClock, FolderKanban, Plus, Users } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { clientOptions, listProjects } from "@/lib/repo";
import {
  cn,
  daysUntil,
  formatDateShort,
  formatMoney,
  projectStatus,
  statusTone,
} from "@/lib/utils";
import { Badge, EmptyState, PageHeader, ProgressBar } from "@/components/ui";
import { SearchBox } from "@/components/forms";

export const dynamic = "force-dynamic";

const TABS = [
  { value: "", label: "All" },
  { value: "planning", label: "Planning" },
  { value: "in_progress", label: "In progress" },
  { value: "review", label: "In review" },
  { value: "completed", label: "Completed" },
  { value: "on_hold", label: "On hold" },
];

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  const user = await requirePermission("projects.read");
  const params = await searchParams;
  const [projects, clients] = await Promise.all([
    listProjects(user.id, { search: params.q, status: params.status }),
    clientOptions(user.id),
  ]);

  const buildHref = (status: string) => {
    const search = new URLSearchParams();
    if (params.q) search.set("q", params.q);
    if (status) search.set("status", status);
    const query = search.toString();
    return query ? `/projects?${query}` : "/projects";
  };

  return (
    <div>
      <PageHeader
        title="Projects"
        subtitle="Delivery work across every client, with budgets and deadlines in view."
        action={
          <Link href="/projects/new" className="btn-primary">
            <Plus className="h-4 w-4" /> New project
          </Link>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="hide-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1">
          {TABS.map((tab) => {
            const active = (params.status ?? "") === tab.value;
            return (
              <Link
                key={tab.label}
                href={buildHref(tab.value)}
                className={cn(
                  "shrink-0 rounded-xl px-3 py-1.5 text-sm font-medium transition",
                  active
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100",
                )}
              >
                {tab.label}
              </Link>
            );
          })}
        </div>
        <SearchBox placeholder="Search projects…" className="sm:w-72" />
      </div>

      {clients.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title="Add a client first"
            description="Projects always belong to a client. Create one to get started."
            action={
              <Link href="/clients/new" className="btn-primary">
                Add a client
              </Link>
            }
          />
        </div>
      ) : projects.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<FolderKanban className="h-5 w-5" />}
            title={params.q ? "No projects match that search" : "No projects yet"}
            description="Track a new piece of work with a budget and deadline."
            action={
              <Link href="/projects/new" className="btn-primary">
                <Plus className="h-4 w-4" /> New project
              </Link>
            }
          />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {projects.map((project) => {
            const days = daysUntil(project.dueDate);
            const late =
              days !== null && days < 0 && project.status !== "completed";
            return (
              <Link
                key={project.id}
                href={`/projects/${project.id}`}
                className="card card-hover flex flex-col p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800">
                      {project.name}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {project.clientName}
                    </p>
                  </div>
                  <Badge tone={statusTone(projectStatus, project.status)} />
                </div>

                {project.description ? (
                  <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-slate-500">
                    {project.description}
                  </p>
                ) : null}

                <div className="mt-3 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      {project.doneTaskCount}/{project.taskCount} tasks done
                    </span>
                    <span className="tabular-nums">
                      {formatMoney(project.budgetCents, user.currency)} budget
                    </span>
                  </div>
                  <ProgressBar
                    value={project.doneTaskCount}
                    total={project.taskCount || 1}
                  />
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px]">
                  <span className="text-slate-500">
                    Invoiced {formatMoney(project.invoicedCents, user.currency)}
                  </span>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1",
                      late ? "font-medium text-rose-600" : "text-slate-500",
                    )}
                  >
                    <CalendarClock className="h-3.5 w-3.5" />
                    {project.dueDate
                      ? late
                        ? `${Math.abs(days!)}d overdue`
                        : `Due ${formatDateShort(project.dueDate)}`
                      : "No deadline"}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
