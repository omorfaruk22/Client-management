import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CalendarClock,
  CheckSquare,
  FileText,
  Pencil,
  Plus,
  Trash2,
  Wallet,
} from "lucide-react";
import {
  createTaskAction,
  toggleTaskAction,
} from "@/app/actions/tasks";
import { deleteProjectAction, setProjectStatusAction } from "@/app/actions/projects";
import { AutoForm, ConfirmForm, InlineSelect } from "@/components/forms";
import { TaskQuickAdd } from "@/components/TaskQuickAdd";
import {
  Badge,
  EmptyState,
  ProgressBar,
  SectionCard,
} from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { customFieldsFor, getProject, listInvoices, listTasks } from "@/lib/repo";
import { CustomFieldsList } from "@/components/CustomFields";
import {
  cn,
  daysUntil,
  formatDate,
  formatMoney,
  invoiceStatus,
  projectStatus,
  statusTone,
  taskPriority,
} from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePermission("projects.read");
  const { id } = await params;
  const project = await getProject(user.id, id);
  if (!project) notFound();

  const [tasks, invoices, customFields] = await Promise.all([
    listTasks(user.id, { projectId: project.id }),
    listInvoices(user.id, { projectId: project.id }),
    customFieldsFor("project"),
  ]);

  const currency = user.currency;
  const done = tasks.filter((task) => task.status === "done").length;
  const invoiced = invoices
    .filter((invoice) => invoice.status !== "void")
    .reduce((sum, invoice) => sum + invoice.totalCents, 0);
  const days = daysUntil(project.dueDate);
  const late = days !== null && days < 0 && project.status !== "completed";

  return (
    <div>
      <Link
        href="/projects"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800"
      >
        <ArrowLeft className="h-4 w-4" /> Projects
      </Link>

      <div className="card mb-4 p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight text-slate-900">
                {project.name}
              </h1>
              <Badge tone={statusTone(projectStatus, project.status)} />
              {late ? (
                <span className="badge bg-rose-50 text-rose-700 ring-rose-200">
                  {Math.abs(days!)}d overdue
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-sm text-slate-500">
              <Link
                href={`/clients/${project.clientId}`}
                className="font-medium text-brand-600 hover:text-brand-700"
              >
                {project.clientName}
              </Link>
              {project.startDate ? ` · started ${formatDate(project.startDate)}` : ""}
              {project.dueDate ? ` · due ${formatDate(project.dueDate)}` : ""}
            </p>
            {project.description ? (
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600">
                {project.description}
              </p>
            ) : null}
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <AutoForm action={setProjectStatusAction}>
              <input type="hidden" name="id" value={project.id} />
              <InlineSelect
                name="status"
                defaultValue={project.status}
                options={[
                  { value: "planning", label: "Planning" },
                  { value: "in_progress", label: "In progress" },
                  { value: "review", label: "In review" },
                  { value: "completed", label: "Completed" },
                  { value: "on_hold", label: "On hold" },
                ]}
                className="py-2 text-sm"
              />
            </AutoForm>
            <Link href={`/projects/${project.id}/edit`} className="btn-secondary">
              <Pencil className="h-4 w-4" /> Edit
            </Link>
            <ConfirmForm
              action={deleteProjectAction}
              message={`Delete ${project.name}? Its tasks will be removed too.`}
            >
              <input type="hidden" name="id" value={project.id} />
              <button type="submit" className="btn-danger">
                <Trash2 className="h-4 w-4" />
              </button>
            </ConfirmForm>
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <SectionCard
            title="Tasks"
            description={`${done} of ${tasks.length} complete`}
            action={
              <div className="w-28">
                <ProgressBar value={done} total={tasks.length || 1} />
              </div>
            }
          >
            {tasks.length === 0 ? (
              <EmptyState
                icon={<CheckSquare className="h-5 w-5" />}
                title="No tasks yet"
                description="Break the work down into small, trackable steps."
              />
            ) : (
              <ul className="divide-y divide-slate-100">
                {tasks.map((task) => (
                  <li key={task.id} className="flex items-center gap-3 px-5 py-3">
                    <form action={toggleTaskAction}>
                      <input type="hidden" name="id" value={task.id} />
                      <input type="hidden" name="current" value={task.status} />
                      <button
                        type="submit"
                        aria-label="Toggle task"
                        className={cn(
                          "flex h-4.5 w-4.5 items-center justify-center rounded border transition",
                          task.status === "done"
                            ? "border-emerald-500 bg-emerald-500 text-white"
                            : "border-slate-300 hover:border-brand-400",
                        )}
                      >
                        {task.status === "done" ? (
                          <svg viewBox="0 0 20 20" className="h-3 w-3 fill-current">
                            <path d="M7.6 13.4 4.2 10l-1.4 1.4 4.8 4.8L17.2 6.6 15.8 5.2z" />
                          </svg>
                        ) : null}
                      </button>
                    </form>
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          "truncate text-sm",
                          task.status === "done"
                            ? "text-slate-400 line-through"
                            : "text-slate-700",
                        )}
                      >
                        {task.title}
                      </p>
                      {task.description ? (
                        <p className="truncate text-xs text-slate-400">
                          {task.description}
                        </p>
                      ) : null}
                    </div>
                    {task.dueDate ? (
                      <span className="hidden text-xs text-slate-400 sm:block">
                        {formatDate(task.dueDate)}
                      </span>
                    ) : null}
                    <Badge tone={statusTone(taskPriority, task.priority)} />
                  </li>
                ))}
              </ul>
            )}
            <TaskQuickAdd
              action={createTaskAction}
              projectId={project.id}
              clientId={project.clientId}
            />
          </SectionCard>
        </div>

        <div className="space-y-4">
          <div className="card p-5">
            <h2 className="text-sm font-semibold text-slate-900">Project health</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <dt className="flex items-center gap-2 text-slate-500">
                  <Wallet className="h-4 w-4" /> Budget
                </dt>
                <dd className="font-medium tabular-nums text-slate-800">
                  {formatMoney(project.budgetCents, currency)}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="flex items-center gap-2 text-slate-500">
                  <FileText className="h-4 w-4" /> Invoiced
                </dt>
                <dd className="font-medium tabular-nums text-slate-800">
                  {formatMoney(invoiced, currency)}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="flex items-center gap-2 text-slate-500">
                  <CalendarClock className="h-4 w-4" /> Deadline
                </dt>
                <dd className="font-medium text-slate-800">
                  {project.dueDate ? formatDate(project.dueDate) : "—"}
                </dd>
              </div>
            </dl>
            {project.budgetCents > 0 ? (
              <div className="mt-4 border-t border-slate-100 pt-3">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>Budget used</span>
                  <span className="tabular-nums">
                    {Math.round((invoiced / project.budgetCents) * 100)}%
                  </span>
                </div>
                <ProgressBar
                  value={Math.min(invoiced, project.budgetCents)}
                  total={project.budgetCents}
                  className="mt-1.5"
                />
              </div>
            ) : null}
          </div>

          {customFields.length > 0 ? (
            <SectionCard title="Custom fields" description="Defined by your workspace">
              <div className="p-5">
                <CustomFieldsList defs={customFields} values={project.custom} />
              </div>
            </SectionCard>
          ) : null}

          <SectionCard
            title="Invoices"
            action={
              <Link
                href={`/invoices/new?clientId=${project.clientId}&projectId=${project.id}`}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700"
              >
                <Plus className="h-3.5 w-3.5" /> New
              </Link>
            }
          >
            {invoices.length === 0 ? (
              <EmptyState
                icon={<FileText className="h-5 w-5" />}
                title="No invoices"
                description="Bill this project and track payments."
              />
            ) : (
              <ul className="divide-y divide-slate-100">
                {invoices.map((invoice) => (
                  <li key={invoice.id}>
                    <Link
                      href={`/invoices/${invoice.id}`}
                      className="flex items-center justify-between gap-2 px-5 py-3 hover:bg-slate-50"
                    >
                      <div>
                        <p className="text-sm font-medium text-slate-800">
                          {invoice.number}
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatDate(invoice.issueDate)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-medium tabular-nums text-slate-800">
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
      </div>
    </div>
  );
}
