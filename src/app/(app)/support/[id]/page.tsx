import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { deleteTicketAction, updateTicketAction } from "@/app/actions/support";
import { SubmitButton } from "@/components/forms";
import { PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { getTicket, listUsers } from "@/lib/repo";
import { can } from "@/lib/permissions";
import { formatDate, relativeTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function TicketDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePermission("support.read");
  const { id } = await params;
  const [ticket, users] = await Promise.all([getTicket(id), listUsers()]);
  if (!ticket) notFound();

  const canWrite = can(user.permissions, "support.write");
  const canManage = can(user.permissions, "support.manage");

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/support" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> Support
      </Link>

      <PageHeader
        title={ticket.subject}
        subtitle={`${ticket.clientName} · ${ticket.channel} · opened ${relativeTime(ticket.createdAt)}`}
        action={
          ticket.slaBreached ? (
            <span className="rounded-md bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">
              SLA breached
            </span>
          ) : (
            <span className="rounded-md bg-slate-50 px-2 py-1 text-xs font-medium text-slate-600 ring-1 ring-slate-200">
              {ticket.slaDueAt ? `SLA due ${formatDate(ticket.slaDueAt)}` : "No SLA"}
            </span>
          )
        }
      />

      <section className="card p-5">
        <h2 className="text-sm font-semibold text-slate-900">Client report</h2>
        <p className="mt-2 text-sm whitespace-pre-line text-slate-600">
          {ticket.description ?? "No description was provided."}
        </p>
        <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-xs text-slate-500">Status</dt>
            <dd className="mt-0.5 capitalize text-slate-800">{ticket.status.replace("_", " ")}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Priority</dt>
            <dd className="mt-0.5 capitalize text-slate-800">{ticket.priority}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Assignee</dt>
            <dd className="mt-0.5 text-slate-800">{ticket.assigneeName ?? "Unassigned"}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">First response</dt>
            <dd className="mt-0.5 text-slate-800">
              {ticket.firstResponseAt ? formatDate(ticket.firstResponseAt) : "Not yet"}
            </dd>
          </div>
        </dl>
      </section>

      {canWrite ? (
        <form action={updateTicketAction} className="card mt-4 space-y-4 p-5">
          <input type="hidden" name="id" value={ticket.id} />
          <h2 className="text-sm font-semibold text-slate-900">Move the ticket forward</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label" htmlFor="status">Status</label>
              <select id="status" name="status" defaultValue={ticket.status} className="input">
                <option value="open">Open</option>
                <option value="in_progress">In progress</option>
                <option value="waiting">Waiting on client</option>
                <option value="resolved">Resolved</option>
                <option value="closed">Closed</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="priority">Priority</label>
              <select id="priority" name="priority" defaultValue={ticket.priority} className="input">
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="assigneeId">Assignee</label>
              <select id="assigneeId" name="assigneeId" defaultValue={ticket.assigneeId ?? ""} className="input">
                <option value="">Unassigned</option>
                {users.map((member) => (
                  <option key={member.id} value={member.id}>{member.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="label" htmlFor="description">Update the description</label>
            <textarea id="description" name="description" rows={3} defaultValue={ticket.description ?? ""} className="input resize-y" />
          </div>
          <div className="flex items-center justify-between">
            <SubmitButton>Save changes</SubmitButton>
            {canManage ? (
              <button
                type="submit"
                formAction={deleteTicketAction}
                className="rounded-xl border border-rose-200 px-3 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50"
              >
                Delete ticket
              </button>
            ) : null}
          </div>
        </form>
      ) : null}
    </div>
  );
}
