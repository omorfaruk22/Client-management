import type { CustomFieldDef } from "@/lib/custom-fields";
import { customInputName, formatCustomValue } from "@/lib/custom-fields";

/**
 * Renders the workspace's custom fields inside an existing form.
 *
 * Server component on purpose: definitions come from the store, and the inputs
 * are plain HTML so they submit with the parent form and need no client JS.
 */
export function CustomFieldsForm({
  defs,
  values,
  title = "Custom fields",
  hint = "Fields your workspace added.",
}: {
  defs: CustomFieldDef[];
  values?: Record<string, string> | null;
  title?: string;
  hint?: string;
}) {
  if (defs.length === 0) return null;

  return (
    <section className="card p-5">
      <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
      <p className="mt-0.5 text-xs text-slate-500">{hint}</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {defs.map((def) => {
          const name = customInputName(def.key);
          const value = values?.[def.key] ?? "";
          const id = `cf-${def.id}`;
          const wide = def.type === "textarea" || def.type === "select";

          return (
            <div key={def.id} className={wide ? "sm:col-span-2" : undefined}>
              {def.type === "checkbox" ? (
                <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 px-3 py-2.5">
                  <input
                    id={id}
                    name={name}
                    type="checkbox"
                    defaultChecked={value === "true"}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                  />
                  <span>
                    <span className="block text-sm font-medium text-slate-800">
                      {def.label}
                      {def.required ? <span className="text-rose-500"> *</span> : null}
                    </span>
                    {def.help ? (
                      <span className="mt-0.5 block text-xs text-slate-500">{def.help}</span>
                    ) : null}
                  </span>
                </label>
              ) : (
                <>
                  <label className="label" htmlFor={id}>
                    {def.label}
                    {def.required ? " *" : ""}
                  </label>
                  {def.type === "textarea" ? (
                    <textarea
                      id={id}
                      name={name}
                      rows={3}
                      defaultValue={value}
                      className="input"
                    />
                  ) : def.type === "select" ? (
                    <select
                      id={id}
                      name={name}
                      defaultValue={value}
                      required={def.required}
                      className="input"
                    >
                      <option value="">—</option>
                      {def.options.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id={id}
                      name={name}
                      type={
                        def.type === "number"
                          ? "number"
                          : def.type === "date"
                            ? "date"
                            : def.type === "email"
                              ? "email"
                              : def.type === "url"
                                ? "text"
                                : "text"
                      }
                      step={def.type === "number" ? "any" : undefined}
                      defaultValue={value}
                      required={def.required}
                      className="input"
                      placeholder={def.type === "url" ? "example.com/page" : undefined}
                    />
                  )}
                  {def.help ? (
                    <p className="mt-1 text-xs text-slate-500">{def.help}</p>
                  ) : null}
                </>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** Read-only rendering of the answers, for detail pages. */
export function CustomFieldsList({
  defs,
  values,
}: {
  defs: CustomFieldDef[];
  values?: Record<string, string> | null;
}) {
  if (defs.length === 0) return null;

  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {defs.map((def) => {
        const raw = values?.[def.key] ?? "";
        const display = formatCustomValue(def, raw);
        return (
          <div key={def.id}>
            <dt className="text-xs font-medium tracking-wide text-slate-500 uppercase">
              {def.label}
            </dt>
            <dd className="mt-0.5 text-sm break-words text-slate-800">
              {def.type === "url" && raw ? (
                <a
                  href={raw}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="text-brand-700 underline decoration-brand-200 underline-offset-2 hover:decoration-brand-500"
                >
                  {display}
                </a>
              ) : def.type === "email" && raw ? (
                <a
                  href={`mailto:${raw}`}
                  className="text-brand-700 underline decoration-brand-200 underline-offset-2 hover:decoration-brand-500"
                >
                  {display}
                </a>
              ) : (
                display
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
