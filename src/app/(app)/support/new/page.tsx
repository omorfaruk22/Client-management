import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createTicketAction } from "@/app/actions/support";
import { SubmitButton } from "@/components/forms";
import { PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { clientOptions, listUsers } from "@/lib/repo";

export const dynamic = "force-dynamic";

export default async function NewTicketPage() {
  const user = await requirePermission("support.write");
  const [clients, users] = await Promise.all([clientOptions(user.id), listUsers()]);
  if (clients.length === 0) redirect("/clients/new?from=support");

  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/support" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> Support
      </Link>
      <PageHeader title="New ticket" subtitle="The SLA clock starts as soon as you save." />

      <form action={createTicketAction} className="card space-y-4 p-5">
        <div>
          <label className="label" htmlFor="clientId">Client *</label>
          <select id="clientId" name="clientId" required className="input">
            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.name}{client.company ? ` — ${client.company}` : ""}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="subject">Subject *</label>
          <input id="subject" name="subject" required className="input" placeholder="Invoice PDF shows the wrong address" />
        </div>
        <div>
          <label className="label" htmlFor="description">Description</label>
          <textarea id="description" name="description" rows={4} className="input resize-y" placeholder="What the client reported, in their words…" />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor="priority">Priority</label>
            <select id="priority" name="priority" defaultValue="medium" className="input">
              <option value="high">High — 4h SLA</option>
              <option value="medium">Medium — 24h SLA</option>
              <option value="low">Low — 72h SLA</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="channel">Channel</label>
            <select id="channel" name="channel" defaultValue="portal" className="input">
              <option value="portal">Portal</option>
              <option value="email">Email</option>
              <option value="phone">Phone</option>
              <option value="whatsapp">WhatsApp</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="assigneeId">Assignee</label>
            <select id="assigneeId" name="assigneeId" defaultValue={user.id} className="input">
              {users.map((member) => (
                <option key={member.id} value={member.id}>{member.name}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <Link href="/support" className="btn-secondary">Cancel</Link>
          <SubmitButton>Open ticket</SubmitButton>
        </div>
      </form>
    </div>
  );
}
