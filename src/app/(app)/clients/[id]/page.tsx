import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CheckSquare,
  FileText,
  FolderKanban,
  Globe,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Trash2,
} from "lucide-react";
import {
  addNoteAction,
  deleteClientAction,
  deleteNoteAction,
  setClientStatusAction,
} from "@/app/actions/clients";
import { AutoForm, ConfirmForm, InlineSelect, NotesForm, SubmitButton } from "@/components/forms";
import {
  Avatar,
  Badge,
  EmptyState,
  PageHeader,
  ProgressBar,
  SectionCard,
} from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import {
  getClient,
  listInvoices,
  listNotes,
  listProjects,
  listTasks,
} from "@/lib/repo";
import {
  clientStatus,
  formatDate,
  formatMoney,
  invoiceStatus,
  projectStatus,
  relativeTime,
  statusTone,
  taskStatus,
} from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function ClientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePermission("clients.read");
  const { id } = await params;
  const client = await getClient(user.id, id);
  if (!client) notFound();

  const [projects, invoices, tasks, notes] = await Promise.all([
    listProjects(user.id, { clientId: client.id }),
    listInvoices(user.id, { clientId: client.id }),
    listTasks(user.id, { clientId: client.id }),
    listNotes(user.id, client.id),
  ]);

  const currency = user.currency;
  const invoiced = invoices
    .filter((invoice) => invoice.status !== "void")
    .reduce((sum, invoice) => sum + invoice.totalCents, 0);
  const outstanding = invoices
    .filter((invoice) => ["sent", "overdue"].includes(invoice.status))
    .reduce((sum, invoice) => sum + invoice.totalCents, 0);
  const openTasks = tasks.filter((task) => task.status !== "done");
  const tags = client.tags ? client.tags.split(",").filter(Boolean) : [];

  return (
    <div>
      <Link
        href="/clients"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800"
      >
        <ArrowLeft className="h-4 w-4" /> Clients
      </Link>

      <div className="card mb-4 p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            <Avatar name={client.name} size="lg" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-semibold tracking-tight text-slate-900">
                  {client.name}
                </h1>
                <Badge tone={statusTone(clientStatus, client.status)} />
              </div>
              <p className="mt-0.5 text-sm text-slate-500">
                {client.company ?? "Independent"}
              </p>
              {tags.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600"
                    >
                      #{tag.trim()}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <AutoForm action={setClientStatusAction}>
              <input type="hidden" name="id" value={client.id} />
              <InlineSelect
                name="status"
                defaultValue={client.status}
                options={[
                  { value: "lead", label: "Lead" },
                  { value: "active", label: "Active" },
                  { value: "inactive", label: "Inactive" },
                  { value: "archived", label: "Archived" },
                ]}
                className="py-2 text-sm"
              />
            </AutoForm>
            <Link href={`/clients/${client.id}/edit`} className="btn-secondary">
              <Pencil className="h-4 w-4" /> Edit
            </Link>
            <ConfirmForm
              action={deleteClientAction}
              message={`Delete ${client.name}? This also removes their projects, invoices, tasks and notes.`}
            >
              <input type="hidden" name="id" value={client.id} />
              <button type="submit" className="btn-danger">
                <Trash2 className="h-4 w-4" />
              </button>
            </ConfirmForm>
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: "Projects", value: String(projects.length) },
              {
                label: "Open tasks",
                value: String(openTasks.length),
              },
              { label: "Invoiced", value: formatMoney(invoiced, currency) },
              { label: "Outstanding", value: formatMoney(outstanding, currency) },
            ].map((stat) => (
              <div key={stat.label} className="card p-3.5">
                <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                  {stat.label}
                </p>
                <p className="mt-1 truncate text-base font-semibold tabular-nums text-slate-900">
                  {stat.value}
                </p>
              </div>
            ))}
          </div>

          <SectionCard
            title="Projects"
            action={
              <Link
                href={`/projects/new?clientId=${client.id}`}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </Link>
            }
          >
            {projects.length === 0 ? (
              <EmptyState
                icon={<FolderKanban className="h-5 w-5" />}
                title="No projects yet"
                description="Create a project to track delivery work and deadlines."
              />
            ) : (
              <ul className="divide-y divide-slate-100">
                {projects.map((project) => (
                  <li key={project.id}>
                    <Link
                      href={`/projects/${project.id}`}
                      className="block px-5 py-3.5 transition hover:bg-slate-50"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <p className="truncate text-sm font-medium text-slate-800">
                          {project.name}
                        </p>
                        <Badge tone={statusTone(projectStatus, project.status)} />
                      </div>
                      <div className="mt-2 flex items-center gap-3">
                        <ProgressBar
                          value={project.doneTaskCount}
                          total={project.taskCount}
                          className="max-w-[160px]"
                        />
                        <span className="text-[11px] text-slate-500">
                          {project.doneTaskCount}/{project.taskCount} tasks
                        </span>
                        <span className="ml-auto text-[11px] text-slate-400">
                          {project.dueDate ? `Due ${formatDate(project.dueDate)}` : "No deadline"}
                        </span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard
            title="Invoices"
            action={
              <Link
                href={`/invoices/new?clientId=${client.id}`}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700"
              >
                <Plus className="h-3.5 w-3.5" /> New
              </Link>
            }
          >
            {invoices.length === 0 ? (
              <EmptyState
                icon={<FileText className="h-5 w-5" />}
                title="No invoices yet"
                description="Bill this client and track payments here."
              />
            ) : (
              <table className="w-full">
                <tbody className="divide-y divide-slate-100">
                  {invoices.map((invoice) => (
                    <tr key={invoice.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3">
                        <Link
                          href={`/invoices/${invoice.id}`}
                          className="text-sm font-medium text-slate-800 hover:text-brand-700"
                        >
                          {invoice.number}
                        </Link>
                        <p className="text-xs text-slate-500">
                          Issued {formatDate(invoice.issueDate)}
                        </p>
                      </td>
                      <td className="px-3 py-3">
                        <Badge tone={statusTone(invoiceStatus, invoice.status)} />
                      </td>
                      <td className="px-3 py-3 text-right text-sm font-medium tabular-nums text-slate-800">
                        {formatMoney(invoice.totalCents, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </SectionCard>

          <SectionCard title="Tasks" description={`${openTasks.length} open`}>
            {tasks.length === 0 ? (
              <EmptyState
                icon={<CheckSquare className="h-5 w-5" />}
                title="No tasks yet"
                description="Add follow-ups so nothing slips."
              />
            ) : (
              <ul className="divide-y divide-slate-100">
                {tasks.slice(0, 8).map((task) => (
                  <li key={task.id} className="flex items-center gap-3 px-5 py-3">
                    <span
                      className={
                        task.status === "done"
                          ? "h-4 w-4 shrink-0 rounded border border-emerald-500 bg-emerald-500"
                          : "h-4 w-4 shrink-0 rounded border border-slate-300"
                      }
                    />
                    <span
                      className={
                        task.status === "done"
                          ? "min-w-0 flex-1 text-sm text-slate-400 line-through"
                          : "min-w-0 flex-1 text-sm text-slate-700"
                      }
                    >
                      {task.title}
                    </span>
                    <span className="text-xs text-slate-400">
                      {task.dueDate ? formatDate(task.dueDate) : ""}
                    </span>
                    <Badge tone={statusTone(taskStatus, task.status)} />
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </div>

        <div className="space-y-4">
          <SectionCard title="Contact">
            <dl className="space-y-3 p-5 text-sm">
              {[
                { icon: Mail, label: "Email", value: client.email, href: client.email ? `mailto:${client.email}` : undefined },
                { icon: Phone, label: "Phone", value: client.phone, href: client.phone ? `tel:${client.phone}` : undefined },
                { icon: Globe, label: "Website", value: client.website, href: client.website ? (client.website.startsWith("http") ? client.website : `https://${client.website}`) : undefined },
                { icon: MapPin, label: "Address", value: client.address },
              ].map((row) => (
                <div key={row.label} className="flex gap-3">
                  <row.icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <div className="min-w-0">
                    <dt className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                      {row.label}
                    </dt>
                    <dd className="truncate text-slate-700">
                      {row.value ? (
                        row.href ? (
                          <a
                            href={row.href}
                            target="_blank"
                            rel="noreferrer"
                            className="hover:text-brand-600"
                          >
                            {row.value}
                          </a>
                        ) : (
                          row.value
                        )
                      ) : (
                        <span className="text-slate-400">Not provided</span>
                      )}
                    </dd>
                  </div>
                </div>
              ))}
              <div className="flex gap-3 border-t border-slate-100 pt-3">
                <span className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <dt className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                    Client since
                  </dt>
                  <dd className="text-slate-700">{formatDate(client.createdAt)}</dd>
                </div>
              </div>
            </dl>
            {client.notes ? (
              <div className="border-t border-slate-100 bg-amber-50/50 px-5 py-3">
                <p className="text-[11px] font-semibold tracking-wide text-amber-700 uppercase">
                  Profile notes
                </p>
                <p className="mt-1 text-sm whitespace-pre-line text-slate-700">
                  {client.notes}
                </p>
              </div>
            ) : null}
          </SectionCard>

          <SectionCard title="Internal notes" description="Only your team sees these">
            {notes.length === 0 ? (
              <p className="px-5 py-6 text-center text-sm text-slate-500">
                No notes yet. Log call summaries and decisions here.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {notes.map((note) => (
                  <li key={note.id} className="group flex gap-2 px-5 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm whitespace-pre-line text-slate-700">
                        {note.body}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-400">
                        {relativeTime(note.createdAt)}
                      </p>
                    </div>
                    <form action={deleteNoteAction}>
                      <input type="hidden" name="id" value={note.id} />
                      <button
                        type="submit"
                        className="rounded p-1 text-slate-300 opacity-0 transition group-hover:opacity-100 hover:bg-rose-50 hover:text-rose-500"
                        aria-label="Delete note"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
            <form action={addNoteAction} className="flex gap-2 border-t border-slate-100 p-4">
              <input type="hidden" name="clientId" value={client.id} />
              <input
                name="body"
                required
                placeholder="Add an internal note…"
                className="input"
              />
              <SubmitButton className="btn-secondary shrink-0">Add</SubmitButton>
            </form>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
