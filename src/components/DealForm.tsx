import Link from "next/link";
import { SubmitButton } from "@/components/forms";
import { centsToInput } from "@/lib/utils";
import type { Deal } from "@/lib/types";

const STAGES = [
  "prospecting",
  "qualification",
  "needs_analysis",
  "proposal",
  "negotiation",
  "won",
  "lost",
];

export function DealForm({
  action,
  deal,
  clients,
  owners,
  cancelHref = "/deals",
}: {
  action: (formData: FormData) => Promise<void>;
  deal?: Deal | null;
  clients: Array<{ id: string; name: string; company: string | null }>;
  owners: Array<{ id: string; name: string }>;
  cancelHref?: string;
}) {
  return (
    <form action={action} className="space-y-6">
      {deal ? <input type="hidden" name="id" value={deal.id} /> : null}

      <section className="card p-5">
        <h2 className="text-sm font-semibold text-slate-900">Deal details</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label" htmlFor="name">Deal name *</label>
            <input id="name" name="name" required defaultValue={deal?.name ?? ""} className="input" placeholder="MediCare Plus — Patient app phase 1" />
          </div>
          <div>
            <label className="label" htmlFor="clientId">Client</label>
            <select id="clientId" name="clientId" defaultValue={deal?.clientId ?? ""} className="input">
              <option value="">No client yet</option>
              {clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.name}{client.company ? ` — ${client.company}` : ""}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="ownerId">Deal owner</label>
            <select id="ownerId" name="ownerId" defaultValue={deal?.ownerId ?? ""} className="input">
              <option value="">Unassigned</option>
              {owners.map((owner) => (
                <option key={owner.id} value={owner.id}>{owner.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="value">Deal value</label>
            <input
              id="value" name="value" type="number" min="0" step="0.01"
              defaultValue={deal ? centsToInput(deal.valueCents) : ""}
              className="input" placeholder="540000"
            />
          </div>
          <div>
            <label className="label" htmlFor="probability">Probability (%)</label>
            <input
              id="probability" name="probability" type="number" min="0" max="100" step="5"
              defaultValue={deal?.probability ?? 20}
              className="input"
            />
          </div>
          <div>
            <label className="label" htmlFor="stage">Stage</label>
            <select id="stage" name="stage" defaultValue={deal?.stage ?? "prospecting"} className="input">
              {STAGES.map((stage) => (
                <option key={stage} value={stage}>{stage.replace("_", " ")}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="expectedCloseDate">Expected close</label>
            <input id="expectedCloseDate" name="expectedCloseDate" type="date" defaultValue={deal?.expectedCloseDate ?? ""} className="input" />
          </div>
          <div>
            <label className="label" htmlFor="competitor">Competitor</label>
            <input id="competitor" name="competitor" defaultValue={deal?.competitor ?? ""} className="input" placeholder="Who else is bidding?" />
          </div>
          <div>
            <label className="label" htmlFor="source">Source</label>
            <input id="source" name="source" defaultValue={deal?.source ?? ""} className="input" placeholder="referral" />
          </div>
          {deal?.stage === "lost" || deal?.lostReason ? (
            <div>
              <label className="label" htmlFor="lostReason">Lost reason</label>
              <input id="lostReason" name="lostReason" defaultValue={deal?.lostReason ?? ""} className="input" placeholder="Price, scope, timing…" />
            </div>
          ) : null}
          <div className="sm:col-span-2">
            <label className="label" htmlFor="notes">Sales notes</label>
            <textarea id="notes" name="notes" rows={4} defaultValue={deal?.notes ?? ""} className="input resize-y" placeholder="Decision makers, objections, next steps…" />
          </div>
        </div>
      </section>

      <div className="flex items-center justify-end gap-2">
        <Link href={cancelHref} className="btn-secondary">Cancel</Link>
        <SubmitButton>{deal ? "Save deal" : "Create deal"}</SubmitButton>
      </div>
    </form>
  );
}
