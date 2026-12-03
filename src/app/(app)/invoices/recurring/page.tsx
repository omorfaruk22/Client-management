import Link from "next/link";
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Mail,
  Pause,
  Play,
  Repeat,
  Trash2,
} from "lucide-react";
import {
  createRecurringScheduleAction,
  deleteRecurringScheduleAction,
  runRecurringNowAction,
  toggleRecurringScheduleAction,
} from "@/app/actions/recurring";
import { ConfirmForm, SubmitButton } from "@/components/forms";
import { Badge, EmptyState, PageHeader, SectionCard } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { clientOptions, listProjects, listRecurringSchedules } from "@/lib/repo";
import {
  RECURRING_INTERVALS,
  scheduleSubtotalCents,
  scheduleSummary,
} from "@/lib/recurring";
import { formatDate, formatMoney, todayISO } from "@/lib/utils";

export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  name: "Give the schedule a name of at least 2 characters.",
  client: "Pick the client this retainer bills.",
  interval: "Pick how often it repeats.",
  date: "Pick a valid start date.",
  items: "Add at least one line item with a description.",
  quantity: "Every line needs a quantity above zero.",
  missing: "That schedule no longer exists.",
};

export default async function RecurringInvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string; ran?: string }>;
}) {
  const user = await requirePermission("invoices.write");
  const params = await searchParams;
  const [schedules, clients, projects] = await Promise.all([
    listRecurringSchedules(),
    clientOptions(user.id),
    listProjects(user.id),
  ]);

  const active = schedules.filter((schedule) => schedule.status === "active");
  const dueNow = active.filter((schedule) => schedule.nextRunDate <= todayISO());

  return (
    <div className="mx-auto max-w-5xl">
      <Link
        href="/invoices"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800"
      >
        <ArrowLeft className="h-4 w-4" /> Invoices
      </Link>

      <PageHeader
        title="Recurring invoices"
        subtitle="Retainers that bill themselves: pick a rhythm, and the daily job issues (and optionally emails) each invoice."
        action={
          <form action={runRecurringNowAction}>
            <SubmitButton className="btn-secondary" pendingText="Running…">
              <Play className="h-4 w-4" /> Run due now
            </SubmitButton>
          </form>
        }
      />

      {params.saved === "created" ? (
        <p className="mb-4 flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700 ring-1 ring-emerald-100 ring-inset">
          <CheckCircle2 className="h-4 w-4" /> Schedule created. It will bill from
          its start date, or immediately if that date has passed.
        </p>
      ) : null}
      {params.saved === "paused" || params.saved === "resumed" ? (
        <p className="mb-4 flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700 ring-1 ring-emerald-100 ring-inset">
          <CheckCircle2 className="h-4 w-4" /> Schedule {params.saved}.
        </p>
      ) : null}
      {params.ran !== undefined ? (
        <p className="mb-4 rounded-xl bg-sky-50 px-4 py-3 text-sm text-sky-800 ring-1 ring-sky-100 ring-inset">
          Recurring job finished — {params.ran} invoice
          {params.ran === "1" ? "" : "s"} generated.
        </p>
      ) : null}
      {params.error && ERRORS[params.error] ? (
        <p className="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-100 ring-inset">
          {ERRORS[params.error]}
        </p>
      ) : null}

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {[
          { label: "Active schedules", value: String(active.length) },
          { label: "Due today", value: String(dueNow.length) },
          {
            label: "Billed this month",
            value: String(
              schedules.reduce((count, schedule) => {
                if (!schedule.lastRunAt) return count;
                return schedule.lastRunAt.slice(0, 7) === todayISO().slice(0, 7)
                  ? count + 1
                  : count;
              }, 0),
            ),
          },
        ].map((stat) => (
          <div key={stat.label} className="card p-4">
            <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
              {stat.label}
            </p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900">
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      <SectionCard
        title="Schedules"
        description="Every active plan bills on its own next date; paused plans keep their place."
      >
        {schedules.length === 0 ? (
          <EmptyState
            icon={<Repeat className="h-5 w-5" />}
            title="No recurring invoices yet"
            description="Create a retainer below and it will bill itself every month."
          />
        ) : (
          <ul className="divide-y divide-slate-100">
            {schedules.map((schedule) => {
              const client = clients.find((item) => item.id === schedule.clientId);
              const project = projects.find((item) => item.id === schedule.projectId);
              return (
                <li key={schedule.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-800">
                        {schedule.name}
                      </span>
                      <Badge
                        tone={
                          schedule.status === "active"
                            ? { label: "Active", className: "bg-emerald-50 text-emerald-700", dot: "bg-emerald-500" }
                            : schedule.status === "paused"
                              ? { label: "Paused", className: "bg-amber-50 text-amber-700", dot: "bg-amber-500" }
                              : { label: "Finished", className: "bg-slate-100 text-slate-600", dot: "bg-slate-400" }
                        }
                      />
                      {schedule.emailClient ? (
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                          <Mail className="h-3 w-3" /> emails client
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {client?.name ?? "Unknown client"}
                      {project ? ` · ${project.name}` : ""} ·{" "}
                      {formatMoney(scheduleSubtotalCents(schedule.items), user.currency)} before tax
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-400">
                      <CalendarClock className="h-3 w-3" /> {scheduleSummary(schedule)} · due in{" "}
                      {schedule.dueInDays} day{schedule.dueInDays === 1 ? "" : "s"}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <form action={runRecurringNowAction}>
                      <input type="hidden" name="id" value={schedule.id} />
                      <SubmitButton className="btn-secondary h-8 px-2.5 text-xs" pendingText="…">
                        <Play className="h-3.5 w-3.5" /> Run now
                      </SubmitButton>
                    </form>
                    <form action={toggleRecurringScheduleAction}>
                      <input type="hidden" name="id" value={schedule.id} />
                      <button type="submit" className="btn-secondary h-8 px-2.5 text-xs">
                        {schedule.status === "active" ? (
                          <>
                            <Pause className="h-3.5 w-3.5" /> Pause
                          </>
                        ) : (
                          <>
                            <Play className="h-3.5 w-3.5" /> Resume
                          </>
                        )}
                      </button>
                    </form>
                    <ConfirmForm
                      action={deleteRecurringScheduleAction}
                      message={`Delete “${schedule.name}”? Invoices already issued stay in place.`}
                    >
                      <input type="hidden" name="id" value={schedule.id} />
                      <button
                        type="submit"
                        className="rounded p-1.5 text-slate-300 transition hover:bg-rose-50 hover:text-rose-500"
                        aria-label={`Delete ${schedule.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </ConfirmForm>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </SectionCard>

      <div className="mt-4">
        <SectionCard
          title="New schedule"
          description="One row is enough for a retainer; add more for a fixed bundle."
        >
          {clients.length === 0 ? (
            <p className="px-5 py-4 text-sm text-slate-500">
              Add a client first — a schedule bills a client.
            </p>
          ) : (
            <form action={createRecurringScheduleAction} className="space-y-4 p-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="name">
                    Name *
                  </label>
                  <input
                    id="name"
                    name="name"
                    required
                    minLength={2}
                    maxLength={80}
                    placeholder="Monthly retainer — Shohoj Foods"
                    className="input"
                  />
                </div>
                <div>
                  <label className="label" htmlFor="clientId">
                    Client *
                  </label>
                  <select id="clientId" name="clientId" required className="input">
                    {clients.map((client) => (
                      <option key={client.id} value={client.id}>
                        {client.name}
                        {client.company ? ` · ${client.company}` : ""}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="projectId">
                    Project (optional)
                  </label>
                  <select id="projectId" name="projectId" className="input">
                    <option value="">—</option>
                    {projects.map((project) => (
                      <option key={project.id} value={project.id}>
                        {project.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="interval">
                    Repeats
                  </label>
                  <select id="interval" name="interval" className="input" defaultValue="monthly">
                    {RECURRING_INTERVALS.map((interval) => (
                      <option key={interval.key} value={interval.key}>
                        {interval.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="startDate">
                    First invoice on
                  </label>
                  <input
                    id="startDate"
                    name="startDate"
                    type="date"
                    defaultValue={todayISO()}
                    className="input"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label" htmlFor="dueInDays">
                      Due in (days)
                    </label>
                    <input
                      id="dueInDays"
                      name="dueInDays"
                      type="number"
                      min="0"
                      max="90"
                      defaultValue="14"
                      className="input"
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="maxOccurrences">
                      Stop after
                    </label>
                    <input
                      id="maxOccurrences"
                      name="maxOccurrences"
                      type="number"
                      min="1"
                      placeholder="∞"
                      className="input"
                    />
                  </div>
                </div>
              </div>

              <div>
                <p className="label">Line items *</p>
                <div className="space-y-2">
                  {[0, 1, 2].map((row) => (
                    <div key={row} className="grid grid-cols-12 gap-2">
                      <input
                        name="itemDescription"
                        placeholder={row === 0 ? "Monthly retainer" : "Optional extra line"}
                        aria-label={`Line ${row + 1} description`}
                        className="input col-span-6"
                      />
                      <input
                        name="itemQuantity"
                        type="number"
                        min="0"
                        step="0.01"
                        defaultValue={row === 0 ? "1" : ""}
                        placeholder="Qty"
                        aria-label={`Line ${row + 1} quantity`}
                        className="input col-span-2"
                      />
                      <input
                        name="itemPrice"
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder={`Rate (${user.currency})`}
                        aria-label={`Line ${row + 1} rate`}
                        className="input col-span-3"
                      />
                      <div className="col-span-1 flex items-center text-xs text-slate-400">
                        {row === 0 ? "req" : "—"}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="taxRate">
                    Tax rate (%)
                  </label>
                  <input
                    id="taxRate"
                    name="taxRate"
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    defaultValue="0"
                    className="input"
                  />
                </div>
                <div>
                  <label className="label" htmlFor="notes">
                    Note on every invoice
                  </label>
                  <input
                    id="notes"
                    name="notes"
                    placeholder="Payable within 14 days"
                    className="input"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm text-slate-600">
                <input
                  type="checkbox"
                  name="emailClient"
                  className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                />
                Email the invoice to the client as soon as it is generated
              </label>

              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-slate-400">
                  Dates are UTC. A monthly plan anchored on the 31st uses month ends
                  (31 Jan → 28 Feb → 31 Mar).
                </p>
                <SubmitButton className="btn-primary" pendingText="Creating…">
                  Create schedule
                </SubmitButton>
              </div>
            </form>
          )}
        </SectionCard>
      </div>

      <p className="mt-4 text-xs text-slate-400">
        The daily job runs at 06:00 UTC ({formatDate(todayISO())} for reference) via
        Vercel Cron, and can be triggered by hand with the button above or
        <code className="mx-1 font-mono">GET /api/cron/recurring</code>
        using <code className="font-mono">CRON_SECRET</code>.
      </p>
    </div>
  );
}
