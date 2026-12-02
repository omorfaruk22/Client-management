import Link from "next/link";
import { SubmitButton } from "@/components/forms";
import { centsToInput } from "@/lib/utils";
import type { Lead } from "@/lib/types";

const SOURCES = [
  "manual",
  "website",
  "referral",
  "linkedin",
  "instagram",
  "campaign",
  "walk-in",
  "other",
];

export function LeadForm({
  action,
  lead,
  owners,
  cancelHref = "/leads",
}: {
  action: (formData: FormData) => Promise<void>;
  lead?: Lead | null;
  owners: Array<{ id: string; name: string }>;
  cancelHref?: string;
}) {
  return (
    <form action={action} className="space-y-6">
      {lead ? <input type="hidden" name="id" value={lead.id} /> : null}

      <section className="card p-5">
        <h2 className="text-sm font-semibold text-slate-900">Lead details</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="name">Contact name *</label>
            <input id="name" name="name" required defaultValue={lead?.name ?? ""} className="input" placeholder="Farhan Kabir" />
          </div>
          <div>
            <label className="label" htmlFor="company">Company</label>
            <input id="company" name="company" defaultValue={lead?.company ?? ""} className="input" placeholder="Kabir Textiles" />
          </div>
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input id="email" name="email" type="email" defaultValue={lead?.email ?? ""} className="input" placeholder="name@company.com" />
          </div>
          <div>
            <label className="label" htmlFor="phone">Phone</label>
            <input id="phone" name="phone" defaultValue={lead?.phone ?? ""} className="input" placeholder="+880 1XXX XXXXXX" />
          </div>
          <div>
            <label className="label" htmlFor="website">Website</label>
            <input id="website" name="website" defaultValue={lead?.website ?? ""} className="input" placeholder="company.com" />
          </div>
          <div>
            <label className="label" htmlFor="industry">Industry</label>
            <input id="industry" name="industry" defaultValue={lead?.industry ?? ""} className="input" placeholder="Textiles" />
          </div>
          <div>
            <label className="label" htmlFor="service">Interested service</label>
            <input id="service" name="service" defaultValue={lead?.service ?? ""} className="input" placeholder="ERP integration" />
          </div>
          <div>
            <label className="label" htmlFor="source">Source</label>
            <select id="source" name="source" defaultValue={lead?.source ?? "manual"} className="input">
              {SOURCES.map((source) => (
                <option key={source} value={source}>{source}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="value">Estimated value</label>
            <input
              id="value" name="value" type="number" min="0" step="0.01"
              defaultValue={lead ? centsToInput(lead.valueCents) : ""}
              className="input" placeholder="250000"
            />
          </div>
          <div>
            <label className="label" htmlFor="priority">Priority</label>
            <select id="priority" name="priority" defaultValue={lead?.priority ?? "medium"} className="input">
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="status">Status</label>
            <select id="status" name="status" defaultValue={lead?.status ?? "new"} className="input">
              {["new", "contacted", "qualified", "proposal", "negotiation", "converted", "lost"].map((status) => (
                <option key={status} value={status}>{status}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="ownerId">Assigned to</label>
            <select id="ownerId" name="ownerId" defaultValue={lead?.ownerId ?? ""} className="input">
              <option value="">Unassigned</option>
              {owners.map((owner) => (
                <option key={owner.id} value={owner.id}>{owner.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="followUpDate">Follow-up date</label>
            <input id="followUpDate" name="followUpDate" type="date" defaultValue={lead?.followUpDate ?? ""} className="input" />
          </div>
          {lead?.status === "lost" || lead?.lostReason ? (
            <div>
              <label className="label" htmlFor="lostReason">Lost reason</label>
              <input id="lostReason" name="lostReason" defaultValue={lead?.lostReason ?? ""} className="input" placeholder="Budget, timing, competitor…" />
            </div>
          ) : null}
          <div className="sm:col-span-2">
            <label className="label" htmlFor="notes">Notes</label>
            <textarea id="notes" name="notes" rows={4} defaultValue={lead?.notes ?? ""} className="input resize-y" placeholder="Discovery notes, requirements, next steps…" />
          </div>
        </div>
      </section>

      <div className="flex items-center justify-end gap-2">
        <Link href={cancelHref} className="btn-secondary">Cancel</Link>
        <SubmitButton>{lead ? "Save lead" : "Create lead"}</SubmitButton>
      </div>
    </form>
  );
}
