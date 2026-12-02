import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { calendarEvents } from "@/lib/repo";
import { formatDate, todayISO } from "@/lib/utils";

export const dynamic = "force-dynamic";

const KIND_TONE: Record<string, string> = {
  interaction: "bg-brand-500",
  lead: "bg-sky-500",
  project: "bg-violet-500",
  invoice: "bg-amber-500",
  ticket: "bg-rose-500",
};

const KIND_LABEL: Record<string, string> = {
  interaction: "Communication",
  lead: "Follow-up",
  project: "Project deadline",
  invoice: "Invoice due",
  ticket: "Ticket SLA",
};

export default async function CalendarPage() {
  await requireUser();
  const events = await calendarEvents();
  const today = todayISO();

  const overdue = events.filter((event) => event.date < today);
  const upcoming = events.filter((event) => event.date >= today);
  const monthKey = today.slice(0, 7);
  const thisMonth = upcoming.filter((event) => event.date.slice(0, 7) === monthKey);

  const groups = new Map<string, typeof events>();
  for (const event of upcoming) {
    const list = groups.get(event.date) ?? [];
    list.push(event);
    groups.set(event.date, list);
  }

  return (
    <div>
      <PageHeader
        title="Calendar"
        subtitle="Follow-ups, deadlines, invoice due dates and SLA clocks — derived from the records themselves."
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        {[
          { label: "Overdue", value: String(overdue.length), tone: "text-rose-600" },
          { label: "This month", value: String(thisMonth.length), tone: "text-slate-900" },
          { label: "All upcoming", value: String(upcoming.length), tone: "text-slate-900" },
        ].map((stat) => (
          <div key={stat.label} className="card px-4 py-3">
            <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">{stat.label}</p>
            <p className={`mt-1 text-lg font-semibold tabular-nums ${stat.tone}`}>{stat.value}</p>
          </div>
        ))}
      </div>

      {overdue.length > 0 ? (
        <section className="mb-5">
          <h2 className="mb-2 px-1 text-xs font-semibold tracking-wide text-rose-600 uppercase">Overdue</h2>
          <ul className="card divide-y divide-slate-100">
            {overdue.slice(0, 10).map((event) => (
              <li key={`${event.kind}-${event.id}`} className="flex items-center gap-3 px-5 py-3">
                <span className={`h-2 w-2 shrink-0 rounded-full ${KIND_TONE[event.kind]}`} />
                <Link href={event.href} className="min-w-0 flex-1 truncate text-sm font-medium text-slate-800 hover:text-brand-700">
                  {event.title}
                </Link>
                <span className="shrink-0 text-xs font-medium text-rose-600">{formatDate(event.date)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {groups.size === 0 ? (
        <div className="card p-10 text-center">
          <CalendarDays className="mx-auto h-6 w-6 text-slate-300" />
          <p className="mt-2 text-sm text-slate-500">Nothing scheduled. Add follow-up dates to leads or deadlines to projects.</p>
        </div>
      ) : (
        <div className="space-y-5">
          {Array.from(groups.entries())
            .slice(0, 14)
            .map(([date, list]) => (
              <section key={date}>
                <h2 className="mb-2 flex items-center gap-2 px-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  {formatDate(date)}
                  {date === today ? (
                    <span className="rounded bg-brand-50 px-1.5 py-0.5 text-[10px] font-semibold text-brand-700">Today</span>
                  ) : null}
                </h2>
                <ul className="card divide-y divide-slate-100">
                  {list.map((event) => (
                    <li key={`${event.kind}-${event.id}`} className="flex items-center gap-3 px-5 py-3">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${KIND_TONE[event.kind]}`} />
                      <div className="min-w-0 flex-1">
                        <Link href={event.href} className="block truncate text-sm font-medium text-slate-800 hover:text-brand-700">
                          {event.title}
                        </Link>
                        <p className="truncate text-xs text-slate-500">
                          {KIND_LABEL[event.kind]}
                          {event.detail ? ` · ${event.detail}` : ""}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
        </div>
      )}
    </div>
  );
}
