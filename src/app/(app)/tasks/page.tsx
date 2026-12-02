import Link from "next/link";
import { CheckSquare, Trash2 } from "lucide-react";
import {
  createTaskAction,
  deleteTaskAction,
  setTaskStatusAction,
} from "@/app/actions/tasks";
import { AutoForm, InlineSelect, SearchBox } from "@/components/forms";
import { TaskQuickAdd } from "@/components/TaskQuickAdd";
import { Badge, PageHeader, ProgressBar } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { clientOptions, listTasks } from "@/lib/repo";
import {
  cn,
  daysUntil,
  formatDateShort,
  statusTone,
  taskPriority,
} from "@/lib/utils";

export const dynamic = "force-dynamic";

const COLUMNS = [
  { key: "todo", label: "To do", accent: "bg-slate-400" },
  { key: "in_progress", label: "In progress", accent: "bg-brand-500" },
  { key: "done", label: "Done", accent: "bg-emerald-500" },
];

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; priority?: string }>;
}) {
  const user = await requirePermission("tasks.read");
  const params = await searchParams;

  const [tasks, clients] = await Promise.all([
    listTasks(user.id, { search: params.q, priority: params.priority }),
    clientOptions(user.id),
  ]);

  const done = tasks.filter((task) => task.status === "done").length;
  const overdue = tasks.filter((task) => {
    const days = daysUntil(task.dueDate);
    return task.status !== "done" && days !== null && days < 0;
  }).length;

  return (
    <div>
      <PageHeader
        title="Tasks"
        subtitle="One list for everything you promised a client — grouped by where it stands."
      />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <SearchBox placeholder="Search tasks…" className="w-full sm:w-64" />
          <div className="flex gap-1">
            {[
              { value: "", label: "Any priority" },
              { value: "high", label: "High" },
              { value: "medium", label: "Medium" },
              { value: "low", label: "Low" },
            ].map((option) => {
              const active = (params.priority ?? "") === option.value;
              const search = new URLSearchParams();
              if (params.q) search.set("q", params.q);
              if (option.value) search.set("priority", option.value);
              const query = search.toString();
              return (
                <Link
                  key={option.label}
                  href={query ? `/tasks?${query}` : "/tasks"}
                  className={cn(
                    "rounded-lg px-2.5 py-1.5 text-xs font-medium transition",
                    active
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:bg-slate-100",
                  )}
                >
                  {option.label}
                </Link>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <CheckSquare className="h-3.5 w-3.5" /> {tasks.length - done} open
          </span>
          {overdue > 0 ? (
            <span className="font-medium text-rose-600">{overdue} overdue</span>
          ) : null}
          <div className="w-20">
            <ProgressBar value={done} total={tasks.length || 1} />
          </div>
        </div>
      </div>

      <div className="card mb-4">
        <TaskQuickAdd action={createTaskAction} clients={clients} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {COLUMNS.map((column) => {
          const items = tasks.filter((task) => task.status === column.key);
          return (
            <section key={column.key} className="card flex flex-col overflow-hidden">
              <header className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className={cn("h-2 w-2 rounded-full", column.accent)} />
                  <h2 className="text-sm font-semibold text-slate-800">
                    {column.label}
                  </h2>
                </div>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                  {items.length}
                </span>
              </header>

              <ul className="flex-1 divide-y divide-slate-100">
                {items.length === 0 ? (
                  <li className="px-4 py-10 text-center text-xs text-slate-400">
                    Nothing here
                  </li>
                ) : (
                  items.map((task) => {
                    const days = daysUntil(task.dueDate);
                    const late = days !== null && days < 0 && task.status !== "done";
                    return (
                      <li key={task.id} className="group px-4 py-3">
                        <div className="flex items-start justify-between gap-2">
                          <p
                            className={cn(
                              "text-sm leading-snug",
                              task.status === "done"
                                ? "text-slate-400 line-through"
                                : "font-medium text-slate-800",
                            )}
                          >
                            {task.title}
                          </p>
                          <form action={deleteTaskAction}>
                            <input type="hidden" name="id" value={task.id} />
                            <button
                              type="submit"
                              aria-label="Delete task"
                              className="rounded p-1 text-slate-300 opacity-0 transition group-hover:opacity-100 hover:bg-rose-50 hover:text-rose-500"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </form>
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                          {task.clientName ? (
                            <span className="truncate">{task.clientName}</span>
                          ) : (
                            <span className="text-slate-400">Internal</span>
                          )}
                          {task.projectName ? (
                            <span className="truncate text-slate-400">
                              · {task.projectName}
                            </span>
                          ) : null}
                          {task.dueDate ? (
                            <span className={late ? "font-medium text-rose-600" : ""}>
                              · {formatDateShort(task.dueDate)}
                              {late ? " (overdue)" : ""}
                            </span>
                          ) : null}
                        </div>

                        <div className="mt-2 flex items-center justify-between gap-2">
                          <Badge tone={statusTone(taskPriority, task.priority)} />
                          <AutoForm action={setTaskStatusAction}>
                            <input type="hidden" name="id" value={task.id} />
                            <InlineSelect
                              name="status"
                              defaultValue={task.status}
                              options={[
                                { value: "todo", label: "To do" },
                                { value: "in_progress", label: "In progress" },
                                { value: "done", label: "Done" },
                              ]}
                            />
                          </AutoForm>
                        </div>
                      </li>
                    );
                  })
                )}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
