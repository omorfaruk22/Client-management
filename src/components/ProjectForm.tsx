import Link from "next/link";
import type { Project } from "@/lib/types";
import type { CustomFieldDef } from "@/lib/custom-fields";
import { CustomFieldsForm } from "@/components/CustomFields";
import { SubmitButton } from "@/components/forms";
import { centsToInput } from "@/lib/utils";

const STATUSES = [
  { value: "planning", label: "Planning" },
  { value: "in_progress", label: "In progress" },
  { value: "review", label: "In review" },
  { value: "completed", label: "Completed" },
  { value: "on_hold", label: "On hold" },
];

export function ProjectForm({
  action,
  project,
  clients,
  defaultClientId,
  customFields = [],
  cancelHref = "/projects",
}: {
  action: (formData: FormData) => Promise<void>;
  project?: Project | null;
  clients: Array<{ id: string; name: string; company: string | null }>;
  defaultClientId?: string;
  customFields?: CustomFieldDef[];
  cancelHref?: string;
}) {
  return (
    <form action={action} className="space-y-6">
      {project ? <input type="hidden" name="id" value={project.id} /> : null}

      <section className="card p-5">
        <h2 className="text-sm font-semibold text-slate-900">Project details</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label" htmlFor="name">
              Project name *
            </label>
            <input
              id="name"
              name="name"
              required
              defaultValue={project?.name ?? ""}
              className="input"
              placeholder="Storefront revamp"
            />
          </div>
          <div>
            <label className="label" htmlFor="clientId">
              Client *
            </label>
            <select
              id="clientId"
              name="clientId"
              required
              defaultValue={project?.clientId ?? defaultClientId ?? clients[0]?.id ?? ""}
              className="input"
            >
              {clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.name}
                  {client.company ? ` — ${client.company}` : ""}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="status">
              Status
            </label>
            <select
              id="status"
              name="status"
              defaultValue={project?.status ?? "planning"}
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
            <label className="label" htmlFor="description">
              Description
            </label>
            <textarea
              id="description"
              name="description"
              rows={3}
              defaultValue={project?.description ?? ""}
              className="input resize-y"
              placeholder="What are you building and why?"
            />
          </div>
          <div>
            <label className="label" htmlFor="budget">
              Budget
            </label>
            <input
              id="budget"
              name="budget"
              type="number"
              min="0"
              step="0.01"
              defaultValue={project ? centsToInput(project.budgetCents) : ""}
              className="input"
              placeholder="150000"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="startDate">
                Start date
              </label>
              <input
                id="startDate"
                name="startDate"
                type="date"
                defaultValue={project?.startDate ?? ""}
                className="input"
              />
            </div>
            <div>
              <label className="label" htmlFor="dueDate">
                Due date
              </label>
              <input
                id="dueDate"
                name="dueDate"
                type="date"
                defaultValue={project?.dueDate ?? ""}
                className="input"
              />
            </div>
          </div>
        </div>
      </section>

      <CustomFieldsForm defs={customFields} values={project?.custom} />

      <div className="flex items-center justify-end gap-2">
        <Link href={cancelHref} className="btn-secondary">
          Cancel
        </Link>
        <SubmitButton>{project ? "Save changes" : "Create project"}</SubmitButton>
      </div>
    </form>
  );
}
