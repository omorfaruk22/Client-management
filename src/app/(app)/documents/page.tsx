import Link from "next/link";
import { Download, FileText, Paperclip, Trash2, Upload } from "lucide-react";
import { deleteAttachmentAction, uploadAttachmentAction } from "@/app/actions/documents";
import { SubmitButton } from "@/components/forms";
import { EmptyState, PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { listAttachments, listClients, listExpenses, listInvoices, listTickets } from "@/lib/repo";
import { attachmentLimit, storageStatus } from "@/lib/storage";
import { can } from "@/lib/permissions";
import { formatDate, toCents } from "@/lib/utils";

export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  target: "Choose which record the file belongs to.",
  file: "Pick a file first.",
  size: "That file is larger than the attachment limit.",
  upload: "The storage provider rejected that file — nothing was saved.",
};

const humanSize = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

const ENTITY_LABEL: Record<string, string> = {
  client: "Client",
  invoice: "Invoice",
  expense: "Expense",
  ticket: "Ticket",
};

export default async function DocumentsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; deleted?: string; error?: string }>;
}) {
  const user = await requirePermission("documents.read");
  const storage = storageStatus();
  const params = await searchParams;
  const [attachments, clients, invoices, expenses, tickets] = await Promise.all([
    listAttachments({ limit: 100 }),
    listClients(user.id),
    listInvoices(user.id),
    listExpenses(),
    listTickets(),
  ]);
  const canUpload =
    can(user.permissions, "invoices.write") ||
    can(user.permissions, "clients.write") ||
    can(user.permissions, "expenses.write") ||
    can(user.permissions, "support.write");

  const options = [
    ...clients.map((client) => ({ value: `client|${client.id}|${client.name}`, label: `Client · ${client.name}` })),
    ...invoices
      .slice(0, 40)
      .map((invoice) => ({ value: `invoice|${invoice.id}|${invoice.number}`, label: `Invoice · ${invoice.number}` })),
    ...expenses
      .slice(0, 40)
      .map((expense) => ({ value: `expense|${expense.id}|${expense.description}`, label: `Expense · ${expense.description}` })),
    ...tickets
      .slice(0, 40)
      .map((ticket) => ({ value: `ticket|${ticket.id}|${ticket.subject}`, label: `Ticket · ${ticket.subject}` })),
  ];

  return (
    <div>
      <PageHeader
        title="Documents"
        subtitle="Contracts, receipts, screenshots — attached to the record they belong to and readable by the right roles."
      />

      {params.error ? (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {ERRORS[params.error] ?? "Upload failed."}
        </div>
      ) : null}
      {params.saved ? (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          File attached.
        </div>
      ) : null}
      {params.deleted ? (
        <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
          File removed.
        </div>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
        <div className="card overflow-hidden">
          {attachments.length === 0 ? (
            <EmptyState
              icon={<Paperclip className="h-5 w-5" />}
              title="No documents yet"
              description="Attach the signed contract to the client and the deposit receipt to the invoice."
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {attachments.map((attachment) => (
                <li key={attachment.id} className="flex items-center gap-3 px-5 py-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                    <FileText className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-800">{attachment.name}</p>
                    <p className="truncate text-xs text-slate-500">
                      {ENTITY_LABEL[attachment.entityType]} · {attachment.entityLabel} ·{" "}
                      {humanSize(attachment.size)} · {attachment.uploadedBy} · {formatDate(attachment.createdAt)}
                    </p>
                  </div>
                  <a
                    href={`/api/files/${attachment.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                    title="Open file"
                  >
                    <Download className="h-4 w-4" />
                  </a>
                  {canUpload ? (
                    <form action={deleteAttachmentAction}>
                      <input type="hidden" name="id" value={attachment.id} />
                      <button
                        type="submit"
                        className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="Delete file"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </form>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>

        {canUpload ? (
          <section className="card h-fit p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Upload className="h-4 w-4 text-brand-600" /> Attach a file
            </h2>
            <form action={uploadAttachmentAction} className="mt-4 space-y-3" encType="multipart/form-data">
              <div>
                <label className="label" htmlFor="target">Belongs to</label>
                <select id="target" name="target" required className="input">
                  {options.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="file">File</label>
                <input
                  id="file"
                  name="file"
                  type="file"
                  required
                  className="block w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-700"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  PDF, image or office file, up to {attachmentLimit() / (1024 * 1024)} MB ·{" "}
                  {storage.driver === "cloudinary"
                    ? `stored on Cloudinary (${storage.cloudName})`
                    : "stored in the database"}
                </p>
              </div>
              <SubmitButton className="btn-primary w-full justify-center">Upload</SubmitButton>
            </form>
            <p className="mt-4 text-[11px] leading-relaxed text-slate-500">
              Uploads are stored in the database and served through a permission-checked route, so a role without
              access to invoices cannot open invoice attachments.
            </p>
          </section>
        ) : null}
      </div>
    </div>
  );
}
