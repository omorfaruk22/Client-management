import Link from "next/link";
import { CheckCircle2, Settings2, SlidersHorizontal, Trash2 } from "lucide-react";
import {
  createCustomFieldAction,
  deleteCustomFieldAction,
  updateCustomFieldAction,
} from "@/app/actions/custom-fields";
import { ConfirmForm, SubmitButton } from "@/components/forms";
import { EmptyState, PageHeader, SectionCard } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import {
  CUSTOM_ENTITIES,
  CUSTOM_FIELD_LIMIT,
  FIELD_TYPES,
  type CustomFieldDef,
} from "@/lib/custom-fields";
import { can } from "@/lib/permissions";
import { listCustomFields } from "@/lib/repo";

export const dynamic = "force-dynamic";

const SAVED: Record<string, string> = {
  created: "Custom field added. It is already on the matching forms.",
  updated: "Custom field updated.",
  deleted: "Custom field deleted. Values already saved are kept on the records.",
};

const ERRORS: Record<string, string> = {
  label: "Give the field a label of at least 2 characters.",
  key: "The key must contain letters or numbers.",
  entity: "Pick which record type the field belongs to.",
  type: "Pick a supported field type.",
  options: "A dropdown needs at least two options.",
  duplicate: "That key is already used by another field on this record type.",
  limit: `You can add at most ${CUSTOM_FIELD_LIMIT} fields per record type.`,
  missing: "That field no longer exists.",
};

const TYPE_LABEL = new Map(FIELD_TYPES.map((type) => [type.value, type.label]));

function FieldRow({
  field,
  canWrite,
  canManage,
}: {
  field: CustomFieldDef;
  canWrite: boolean;
  canManage: boolean;
}) {
  return (
    <li className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-slate-800">{field.label}</span>
          {field.required ? (
            <span className="rounded-md bg-rose-50 px-1.5 py-0.5 text-[11px] font-medium text-rose-600">
              Required
            </span>
          ) : null}
          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
            {TYPE_LABEL.get(field.type) ?? field.type}
          </span>
        </div>
        <p className="mt-0.5 font-mono text-[11px] text-slate-400">{field.key}</p>
        {field.help ? (
          <p className="mt-0.5 text-xs text-slate-500">{field.help}</p>
        ) : null}
        {field.type === "select" ? (
          <p className="mt-1 text-xs text-slate-500">
            Options: {field.options.join(" · ") || "—"}
          </p>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {canWrite ? (
          <form action={updateCustomFieldAction} className="flex items-center gap-1.5">
            <input type="hidden" name="id" value={field.id} />
            <input
              name="label"
              defaultValue={field.label}
              aria-label={`Rename ${field.label}`}
              className="input h-8 w-36 text-xs"
            />
            <button type="submit" className="btn-secondary h-8 px-2 text-xs">
              Save
            </button>
          </form>
        ) : null}
        {canManage ? (
          <ConfirmForm
            action={deleteCustomFieldAction}
            message={`Delete “${field.label}”? Saved answers stay on existing records but will no longer show.`}
          >
            <input type="hidden" name="id" value={field.id} />
            <input type="hidden" name="entity" value={field.entity} />
            <button
              type="submit"
              className="rounded p-1.5 text-slate-300 transition hover:bg-rose-50 hover:text-rose-500"
              aria-label={`Delete ${field.label}`}
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </ConfirmForm>
        ) : null}
      </div>
    </li>
  );
}

export default async function CustomFieldsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const user = await requirePermission("custom.read");
  const params = await searchParams;
  const fields = await listCustomFields();
  const canWrite = can(user.permissions, "custom.write");
  const canManage = can(user.permissions, "custom.manage");

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Custom fields"
        subtitle="Add the extra details your business tracks — VAT numbers, contract types, PO references — without a schema change."
        action={
          <Link href="/settings" className="btn-secondary">
            <Settings2 className="h-4 w-4" /> Settings
          </Link>
        }
      />

      {params.saved && SAVED[params.saved] ? (
        <p className="mb-4 flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700 ring-1 ring-emerald-100 ring-inset">
          <CheckCircle2 className="h-4 w-4" /> {SAVED[params.saved]}
        </p>
      ) : null}
      {params.error && ERRORS[params.error] ? (
        <p className="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-100 ring-inset">
          {ERRORS[params.error]}
        </p>
      ) : null}

      <p className="mb-4 rounded-xl bg-slate-50 px-4 py-3 text-xs text-slate-500 ring-1 ring-slate-100 ring-inset">
        Values are validated on save (numbers, dates, emails, links, dropdown
        choices and required fields), stored on each record and shown on its
        detail page. Removing a field never touches answers already saved.
      </p>

      <div className="space-y-4">
        {CUSTOM_ENTITIES.map((entity) => {
          const rows = fields.filter((field) => field.entity === entity.key);
          const full = rows.length >= CUSTOM_FIELD_LIMIT;

          return (
            <SectionCard
              key={entity.key}
              title={entity.label}
              description={`${rows.length} of ${CUSTOM_FIELD_LIMIT} fields · shown on every ${entity.key} form and detail page`}
            >
              {rows.length === 0 ? (
                <EmptyState
                  icon={<SlidersHorizontal className="h-5 w-5" />}
                  title={`No custom fields on ${entity.label.toLowerCase()} yet`}
                  description="Add the first one below — it appears on the form straight away."
                />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {rows.map((field) => (
                    <FieldRow
                      key={field.id}
                      field={field}
                      canWrite={canWrite}
                      canManage={canManage}
                    />
                  ))}
                </ul>
              )}

              {canWrite ? (
                <form
                  action={createCustomFieldAction}
                  className="border-t border-slate-100 bg-slate-50/60 p-5"
                >
                  <input type="hidden" name="entity" value={entity.key} />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="label" htmlFor={`label-${entity.key}`}>
                        Label
                      </label>
                      <input
                        id={`label-${entity.key}`}
                        name="label"
                        required
                        minLength={2}
                        maxLength={60}
                        placeholder={
                          entity.key === "client" ? "VAT number" : "Contract type"
                        }
                        className="input"
                        disabled={full}
                      />
                    </div>
                    <div>
                      <label className="label" htmlFor={`type-${entity.key}`}>
                        Type
                      </label>
                      <select
                        id={`type-${entity.key}`}
                        name="type"
                        className="input"
                        defaultValue="text"
                        disabled={full}
                      >
                        {FIELD_TYPES.map((type) => (
                          <option key={type.value} value={type.value}>
                            {type.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="label" htmlFor={`options-${entity.key}`}>
                        Dropdown options
                      </label>
                      <input
                        id={`options-${entity.key}`}
                        name="options"
                        placeholder="Retainer, Fixed price, Hourly"
                        className="input"
                        disabled={full}
                      />
                      <p className="mt-1 text-[11px] text-slate-400">
                        Only used by the Dropdown type — separate with commas.
                      </p>
                    </div>
                    <div>
                      <label className="label" htmlFor={`help-${entity.key}`}>
                        Helper text
                      </label>
                      <input
                        id={`help-${entity.key}`}
                        name="help"
                        maxLength={160}
                        placeholder="Shown under the input"
                        className="input"
                        disabled={full}
                      />
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <label className="flex items-center gap-2 text-sm text-slate-600">
                      <input
                        type="checkbox"
                        name="required"
                        className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                        disabled={full}
                      />
                      Required when saving a {entity.key}
                    </label>
                    <SubmitButton className="btn-primary" pendingText="Adding…">
                      Add field
                    </SubmitButton>
                  </div>
                  {full ? (
                    <p className="mt-2 text-xs text-amber-700">
                      Limit reached — delete a field before adding another.
                    </p>
                  ) : null}
                </form>
              ) : (
                <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
                  Your role can use these fields but not change them.
                </p>
              )}
            </SectionCard>
          );
        })}
      </div>

      <p className="mt-4 text-xs text-slate-400">
        Tip: rename a field freely. The stored key (for example{" "}
        <code className="font-mono">vat_number</code>) never changes, so answers
        already saved stay attached.
      </p>
    </div>
  );
}
