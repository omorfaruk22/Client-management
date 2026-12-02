import Link from "next/link";
import { BellRing, CheckCheck } from "lucide-react";
import { markNotificationsReadAction } from "@/app/actions/automation";
import { EmptyState, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listNotifications } from "@/lib/repo";
import { relativeTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

const TONE: Record<string, string> = {
  automation: "bg-amber-100 text-amber-700",
  payment: "bg-emerald-100 text-emerald-700",
  sla: "bg-rose-100 text-rose-700",
  task: "bg-sky-100 text-sky-700",
  system: "bg-slate-100 text-slate-600",
};

export default async function NotificationsPage() {
  const user = await requireUser();
  const notifications = await listNotifications(user.id, { limit: 60 });
  const unread = notifications.filter((item) => !item.readAt).length;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Notifications"
        subtitle={unread === 0 ? "You're all caught up." : `${unread} unread`}
        action={
          unread > 0 ? (
            <form action={markNotificationsReadAction}>
              <button type="submit" className="btn-secondary">
                <CheckCheck className="h-4 w-4" /> Mark all read
              </button>
            </form>
          ) : null
        }
      />

      <div className="card overflow-hidden">
        {notifications.length === 0 ? (
          <EmptyState
            icon={<BellRing className="h-5 w-5" />}
            title="Nothing here yet"
            description="Automation rules and assignments land here — no email server required."
          />
        ) : (
          <ul className="divide-y divide-slate-100">
            {notifications.map((item) => (
              <li key={item.id} className={item.readAt ? "px-5 py-3.5" : "bg-brand-50/40 px-5 py-3.5"}>
                <div className="flex items-start gap-3">
                  <span className={`mt-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase ${TONE[item.kind]}`}>
                    {item.kind}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-800">
                      {item.href ? (
                        <Link href={item.href} className="hover:text-brand-700">{item.title}</Link>
                      ) : (
                        item.title
                      )}
                    </p>
                    {item.body ? <p className="mt-0.5 text-xs text-slate-500">{item.body}</p> : null}
                  </div>
                  <span className="shrink-0 text-[11px] text-slate-400">{relativeTime(item.createdAt)}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
