import Link from "next/link";
import type { Client, ClientStatus } from "@/lib/types";
import type { CustomFieldDef } from "@/lib/custom-fields";
import { CustomFieldsForm } from "@/components/CustomFields";
import { SubmitButton } from "@/components/forms";

const STATUSES: { value: ClientStatus; label: string }[] = [
  { value: "lead", label: "Lead" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "archived", label: "Archived" },
];

export function ClientForm({
  action,
  client,
  customFields = [],
  cancelHref = "/clients",
}: {
  action: (formData: FormData) => Promise<void>;
  client?: Client | null;
  customFields?: CustomFieldDef[];
  cancelHref?: string;
}) {
  return (
    <form action={action} className="space-y-6">
      {client ? <input type="hidden" name="id" value={client.id} /> : null}

      <section className="card p-5">
        <h2 className="text-sm font-semibold text-slate-900">Who is this client?</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          The basics help you find them quickly later.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="name">
              Contact name *
            </label>
            <input
              id="name"
              name="name"
              required
              defaultValue={client?.name ?? ""}
              className="input"
              placeholder="Ayesha Rahman"
            />
          </div>
          <div>
            <label className="label" htmlFor="company">
              Company
            </label>
            <input
              id="company"
              name="company"
              defaultValue={client?.company ?? ""}
              className="input"
              placeholder="Shohoj Foods"
            />
          </div>
          <div>
            <label className="label" htmlFor="email">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              defaultValue={client?.email ?? ""}
              className="input"
              placeholder="name@company.com"
            />
          </div>
          <div>
            <label className="label" htmlFor="phone">
              Phone
            </label>
            <input
              id="phone"
              name="phone"
              defaultValue={client?.phone ?? ""}
              className="input"
              placeholder="+880 1XXX XXXXXX"
            />
          </div>
          <div>
            <label className="label" htmlFor="website">
              Website
            </label>
            <input
              id="website"
              name="website"
              defaultValue={client?.website ?? ""}
              className="input"
              placeholder="company.com"
            />
          </div>
          <div>
            <label className="label" htmlFor="status">
              Status
            </label>
            <select
              id="status"
              name="status"
              defaultValue={client?.status ?? "lead"}
              className="input"
            >
              {STATUSES.map((status) => (
                <option key={status.value} value={status.value}>
                  {status.label}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="address">
              Address
            </label>
            <input
              id="address"
              name="address"
              defaultValue={client?.address ?? ""}
              className="input"
              placeholder="Gulshan 2, Dhaka"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="tags">
              Tags
            </label>
            <input
              id="tags"
              name="tags"
              defaultValue={client?.tags ?? ""}
              className="input"
              placeholder="retainer, ecommerce"
            />
            <p className="mt-1.5 text-xs text-slate-400">
              Separate tags with commas.
            </p>
          </div>
        </div>
      </section>

      <section className="card p-5">
        <h2 className="text-sm font-semibold text-slate-900">Notes</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Anything worth remembering before the next call.
        </p>
        <textarea
          name="notes"
          rows={4}
          defaultValue={client?.notes ?? ""}
          className="input mt-4 resize-y"
          placeholder="Prefers WhatsApp, invoices on the 1st, technical contact is the CTO…"
        />
      </section>

      <CustomFieldsForm defs={customFields} values={client?.custom} />

      <div className="flex items-center justify-end gap-2">
        <Link href={cancelHref} className="btn-secondary">
          Cancel
        </Link>
        <SubmitButton>{client ? "Save changes" : "Add client"}</SubmitButton>
      </div>
    </form>
  );
}
