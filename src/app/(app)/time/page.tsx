import { Clock, Plus, Timer, Trash2 } from "lucide-react";
import {
  deleteTimeAction,
  logTimeAction,
  startTimerAction,
  stopTimerAction,
} from "@/app/actions/time";
import { SubmitButton } from "@/components/forms";
import { EmptyState, PageHeader, StatCard, SectionCard } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { formatDuration, hoursLabel, timeTotals, weekRange } from "@/lib/time";
import {
  getRunningTimeEntry,
  listProjects,
  listTasks,
  listTimeEntries,
  projectTimeTotals,
} from "@/lib/repo";
import { formatDate, formatMoney, relativeTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  description: "Describe the work before logging it.",
  duration: "Enter a duration between 1 minute and 31 days.",
  date: "Pick the date the work happened.",
  "no-timer": "There is no running timer to stop.",
};

const SAVED: Record<string, string> = {
  started: "Timer started. Remember to stop it when you switch tasks.",
  stopped: "Timer stopped and the entry was saved.",
  logged: "Time logged.",
  deleted: "Time entry deleted.",
};

export default async function TimePage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string; project?: string }>;
}) {
  const user = await requirePermission("time.read");
  const params = await searchParams;

  const week = weekRange();
  const [running, mine, thisWeek, projects, tasks, byProject] = await Promise.all([
    getRunningTimeEntry(user.id),
    listTimeEntries({ ownerId: user.id, limit: 30 }),
    listTimeEntries({ ownerId: user.id, from: week.start, to: week.end, limit: 500 }),
    listProjects(""),
    listTasks(""),
    projectTimeTotals(week.start, week.end),
  ]);

  const canWrite = can(user.permissions, "time.write");
  const canManage = can(user.permissions, "time.manage");
  const totals = timeTotals(thisWeek);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div>
      <PageHeader
        title="Time tracking"
        subtitle="A single running timer per person, manual entries when you forget, and exact billable amounts in minor units."
      />

      {params.error && ERRORS[params.error] ? (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {ERRORS[params.error]}
        </div>
      ) : null}
      {params.saved && SAVED[params.saved] ? (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {SAVED[params.saved]}
        </div>
      ) : null}

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <StatCard
          label="This week"
          value={formatDuration(totals.totalSeconds)}
          hint={`${hoursLabel(totals.totalSeconds)} hours logged`}
          icon={<Clock className="h-4 w-4" />}
        />
        <StatCard
          label="Billable"
          value={formatDuration(totals.billableSeconds)}
          hint={
            totals.billableCents > 0
              ? `${formatMoney(totals.billableCents)} billable value`
              : "Set an hourly rate to price the work"
          }
          icon={<Timer className="h-4 w-4" />}
        />
        <StatCard
          label="Projects touched"
          value={String(byProject.length)}
          hint="Distinct projects in the current week"
          icon={<Clock className="h-4 w-4" />}
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          <SectionCard title={running ? "Running timer" : "Start a timer"}>
            {running ? (
              <div className="p-5">
                <p className="text-sm font-semibold text-slate-900">{running.description}</p>
                <p className="mt-1 text-xs text-slate-500">
                  Started {relativeTime(running.startedAt)}
                  {running.billable ? " · billable" : " · non-billable"}
                  {running.hourlyRateCents > 0
                    ? ` · ${formatMoney(running.hourlyRateCents)}/hour`
                    : ""}
                </p>
                <div className="mt-4 flex items-center gap-3">
                  <span className="rounded-lg bg-amber-50 px-3 py-1.5 text-sm font-semibold text-amber-700 ring-1 ring-amber-100 ring-inset">
                    running since {relativeTime(running.startedAt)}
                  </span>
                  <form action={stopTimerAction}>
                    <input type="hidden" name="id" value={running.id} />
                    <SubmitButton className="btn-secondary" pendingText="Stopping…">
                      Stop timer
                    </SubmitButton>
                  </form>
                </div>
              </div>
            ) : canWrite ? (
              <form action={startTimerAction} className="space-y-3 p-5">
                <div>
                  <label className="label" htmlFor="description">
                    What are you working on?
                  </label>
                  <input
                    id="description"
                    name="description"
                    className="input"
                    placeholder="Design review for the landing page"
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="label" htmlFor="projectId">
                      Project
                    </label>
                    <select id="projectId" name="projectId" className="input" defaultValue="">
                      <option value="">No project</option>
                      {projects.map((project) => (
                        <option key={project.id} value={project.id}>
                          {project.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label" htmlFor="taskId">
                      Task
                    </label>
                    <select id="taskId" name="taskId" className="input" defaultValue="">
                      <option value="">No task</option>
                      {tasks.slice(0, 80).map((task) => (
                        <option key={task.id} value={task.id}>
                          {task.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="label" htmlFor="hourlyRate">
                      Hourly rate (BDT)
                    </label>
                    <input
                      id="hourlyRate"
                      name="hourlyRate"
                      type="number"
                      min="0"
                      step="0.01"
                      defaultValue="0"
                      className="input"
                    />
                  </div>
                  <label className="flex items-end gap-2 pb-2 text-xs text-slate-600">
                    <input type="checkbox" name="billable" defaultChecked className="h-4 w-4" />
                    Billable
                  </label>
                </div>
                <div className="flex justify-end">
                  <SubmitButton pendingText="Starting…">
                    <Timer className="h-4 w-4" /> Start timer
                  </SubmitButton>
                </div>
              </form>
            ) : (
              <p className="px-5 py-6 text-sm text-slate-500">
                You do not have permission to start timers.
              </p>
            )}
          </SectionCard>

          <SectionCard
            title="My entries"
            description="Newest first. Running entries stop counting until they are stopped."
          >
            {mine.length === 0 ? (
              <EmptyState
                icon={<Clock className="h-5 w-5" />}
                title="No time logged yet"
                description="Start the timer above, or log a finished block with the form on the right."
              />
            ) : (
              <div className="overflow-x-auto px-5 py-3">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
                      <th className="pb-2 pr-3">When</th>
                      <th className="pb-2 pr-3">Work</th>
                      <th className="pb-2 pr-3">Project</th>
                      <th className="pb-2 pr-3">Duration</th>
                      <th className="pb-2 pr-3">Value</th>
                      <th className="pb-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {mine.map((entry) => (
                      <tr key={entry.id} className="border-b border-slate-100 last:border-0">
                        <td className="py-2 pr-3 whitespace-nowrap text-slate-500">
                          {formatDate(entry.startedAt)}
                        </td>
                        <td className="max-w-[220px] py-2 pr-3">
                          <p className="truncate font-medium text-slate-700">{entry.description}</p>
                          <p className="text-[11px] text-slate-400">
                            {entry.taskTitle ?? (entry.billable ? "billable" : "non-billable")}
                          </p>
                        </td>
                        <td className="py-2 pr-3 text-slate-600">{entry.projectName ?? "—"}</td>
                        <td className="py-2 pr-3 whitespace-nowrap font-medium text-slate-700">
                          {entry.running ? "running…" : formatDuration(entry.durationSeconds)}
                        </td>
                        <td className="py-2 pr-3 whitespace-nowrap text-slate-600">
                          {entry.amountCents > 0 ? formatMoney(entry.amountCents) : "—"}
                        </td>
                        <td className="py-2 text-right">
                          {canManage || entry.running ? (
                            <form action={deleteTimeAction}>
                              <input type="hidden" name="id" value={entry.id} />
                              <SubmitButton className="btn-ghost text-rose-600" pendingText="…">
                                <Trash2 className="h-3.5 w-3.5" />
                              </SubmitButton>
                            </form>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          <SectionCard title="This week by project">
            {byProject.length === 0 ? (
              <p className="px-5 py-6 text-sm text-slate-500">
                Nothing logged this week yet.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {byProject.map((row) => (
                  <li key={row.projectId} className="flex items-center justify-between px-5 py-3">
                    <span className="text-sm text-slate-700">{row.projectName}</span>
                    <span className="text-xs text-slate-500">
                      {formatDuration(row.seconds)}
                      {row.cents > 0 ? ` · ${formatMoney(row.cents)}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </div>

        {canWrite ? (
          <section className="card h-fit p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Plus className="h-4 w-4 text-brand-600" /> Log time manually
            </h2>
            <form action={logTimeAction} className="mt-4 space-y-3">
              <div>
                <label className="label" htmlFor="log-description">
                  Work
                </label>
                <input
                  id="log-description"
                  name="description"
                  required
                  className="input"
                  placeholder="Client call and follow-up notes"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="date">
                    Date
                  </label>
                  <input
                    id="date"
                    name="date"
                    type="date"
                    required
                    defaultValue={today}
                    className="input"
                  />
                </div>
                <div>
                  <label className="label" htmlFor="log-project">
                    Project
                  </label>
                  <select id="log-project" name="projectId" className="input" defaultValue="">
                    <option value="">No project</option>
                    {projects.map((project) => (
                      <option key={project.id} value={project.id}>
                        {project.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="hours">
                    Hours
                  </label>
                  <input
                    id="hours"
                    name="hours"
                    type="number"
                    min="0"
                    max="744"
                    step="1"
                    defaultValue="1"
                    className="input"
                  />
                </div>
                <div>
                  <label className="label" htmlFor="minutes">
                    Minutes
                  </label>
                  <input
                    id="minutes"
                    name="minutes"
                    type="number"
                    min="0"
                    max="59"
                    step="5"
                    defaultValue="0"
                    className="input"
                  />
                </div>
              </div>
              <div>
                <label className="label" htmlFor="log-rate">
                  Hourly rate (BDT)
                </label>
                <input
                  id="log-rate"
                  name="hourlyRate"
                  type="number"
                  min="0"
                  step="0.01"
                  defaultValue="0"
                  className="input"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-600">
                <input type="checkbox" name="billable" defaultChecked className="h-4 w-4" />
                Billable
              </label>
              <div className="flex justify-end">
                <SubmitButton pendingText="Saving…">Log time</SubmitButton>
              </div>
            </form>
          </section>
        ) : null}
      </div>
    </div>
  );
}
