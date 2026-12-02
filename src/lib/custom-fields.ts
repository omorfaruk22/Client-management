/**
 * Tenant-defined custom fields.
 *
 * A workspace can add its own fields to clients, projects and invoices without a
 * schema migration: definitions live in the `customFields` collection and the
 * answers are stored on the record itself as `custom[key] = "string"`.
 *
 * Everything here is pure so it can be unit tested and reused by the REST API.
 * Values are always strings — empty string means "not answered" — because the
 * document store has no column types and a number round-tripping through JSON
 * should never silently become a float.
 */

export const CUSTOM_ENTITIES = [
  { key: "client", label: "Clients", plural: "clients" },
  { key: "project", label: "Projects", plural: "projects" },
  { key: "invoice", label: "Invoices", plural: "invoices" },
] as const;

export type CustomEntity = (typeof CUSTOM_ENTITIES)[number]["key"];

export const FIELD_TYPES = [
  { value: "text", label: "Short text" },
  { value: "textarea", label: "Long text" },
  { value: "number", label: "Number" },
  { value: "date", label: "Date" },
  { value: "select", label: "Dropdown" },
  { value: "checkbox", label: "Yes / no" },
  { value: "url", label: "Link" },
  { value: "email", label: "Email" },
] as const;

export type CustomFieldType = (typeof FIELD_TYPES)[number]["value"];

export const CUSTOM_FIELD_LIMIT = 25;
export const MAX_LABEL_LENGTH = 60;
export const MAX_OPTIONS = 20;

export type CustomFieldDef = {
  id: string;
  userId: string;
  entity: CustomEntity;
  /** Stable machine name, unique per entity, used as the storage key. */
  key: string;
  label: string;
  type: CustomFieldType;
  options: string[];
  required: boolean;
  help: string | null;
  /** Ascending display order. */
  order: number;
  createdAt: string;
  updatedAt: string;
};

export const isCustomEntity = (value: string): value is CustomEntity =>
  CUSTOM_ENTITIES.some((entity) => entity.key === value);

export const isFieldType = (value: string): value is CustomFieldType =>
  FIELD_TYPES.some((type) => type.value === value);

export const entityLabel = (entity: CustomEntity): string =>
  CUSTOM_ENTITIES.find((item) => item.key === entity)?.label ?? "Records";

/** "VAT number" → "vat_number", "Client ID / CUI" → "client_id_cui". */
export function normalizeCustomKey(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
}

/** Form/HTML input name for a definition — namespaced so it never collides. */
export const customInputName = (key: string): string => `cf_${key}`;

/** Value key used on the stored record. */
export const customValueKey = (key: string): string => key;

export function parseOptions(raw: string | string[] | null | undefined): string[] {
  const list = Array.isArray(raw) ? raw : String(raw ?? "").split(/[\n,]/);
  const seen = new Set<string>();
  const options: string[] = [];
  for (const entry of list) {
    const value = String(entry).trim().slice(0, 60);
    if (!value) continue;
    const dedupeKey = value.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    options.push(value);
    if (options.length >= MAX_OPTIONS) break;
  }
  return options;
}

export type DefinitionInput = {
  entity: string;
  label: string;
  key?: string;
  type: string;
  options?: string | string[];
  required?: boolean;
  help?: string;
};

export type DefinitionResult =
  | { ok: true; value: Omit<CustomFieldDef, "id" | "userId" | "order" | "createdAt" | "updatedAt"> }
  | { ok: false; error: string };

/**
 * Validates a definition. The returned key is derived from the label when the
 * caller leaves it blank, so the UI only ever has to ask for a label.
 */
export function validateDefinition(input: DefinitionInput): DefinitionResult {
  const label = String(input.label ?? "").trim();
  if (label.length < 2) return { ok: false, error: "label" };
  if (label.length > MAX_LABEL_LENGTH) return { ok: false, error: "label" };

  if (!isCustomEntity(input.entity)) return { ok: false, error: "entity" };
  if (!isFieldType(input.type)) return { ok: false, error: "type" };

  const key = normalizeCustomKey(input.key?.trim() || label);
  if (key.length < 2) return { ok: false, error: "key" };

  const options = parseOptions(input.options);
  if (input.type === "select" && options.length < 2) {
    return { ok: false, error: "options" };
  }

  const help = String(input.help ?? "").trim().slice(0, 160);

  return {
    ok: true,
    value: {
      entity: input.entity,
      key,
      label,
      type: input.type,
      options: input.type === "select" ? options : [],
      required: Boolean(input.required),
      help: help.length ? help : null,
    },
  };
}

export type CoerceResult = { value: string; error: string | null };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Strict YYYY-MM-DD check — Date() would happily roll 2026-02-31 into March. */
export function isValidISODate(value: string): boolean {
  const match = DATE_RE.exec(value);
  if (!match) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Turns one raw form value into the canonical stored string. */
export function coerceCustomValue(
  def: Pick<CustomFieldDef, "type" | "options" | "required" | "label" | "key">,
  raw: unknown,
): CoerceResult {
  const empty = def.required ? "required" : null;

  if (def.type === "checkbox") {
    // Checkboxes are absent from FormData when unchecked.
    const on =
      raw === true ||
      ["on", "true", "1", "yes"].includes(String(raw ?? "").trim().toLowerCase());
    if (!on) return { value: "", error: empty };
    return { value: "true", error: null };
  }

  const text = String(raw ?? "").trim();
  if (!text) return { value: "", error: empty };

  switch (def.type) {
    case "number": {
      const cleaned = text.replace(/,/g, "");
      if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return { value: "", error: "number" };
      return { value: cleaned, error: null };
    }
    case "date": {
      if (!isValidISODate(text)) return { value: "", error: "date" };
      return { value: text, error: null };
    }
    case "select": {
      const match = def.options.find((option) => option.toLowerCase() === text.toLowerCase());
      if (!match) return { value: "", error: "option" };
      return { value: match, error: null };
    }
    case "email": {
      if (!EMAIL_RE.test(text)) return { value: "", error: "email" };
      return { value: text.slice(0, 254), error: null };
    }
    case "url": {
      const withScheme = /^https?:\/\//i.test(text) ? text : `https://${text}`;
      try {
        const url = new URL(withScheme);
        if (!url.hostname.includes(".")) return { value: "", error: "url" };
        return { value: url.toString(), error: null };
      } catch {
        return { value: "", error: "url" };
      }
    }
    case "textarea":
      return { value: text.slice(0, 2000), error: null };
    default:
      return { value: text.slice(0, 500), error: null };
  }
}

export type ValuesResult = {
  values: Record<string, string>;
  /** Field labels that failed, in definition order. */
  errors: string[];
};

/**
 * Reads every definition out of a submitted form. Unknown keys are ignored, so a
 * removed field never resurrects a value, and required checks run here rather
 * than in each action.
 */
export function readCustomValues(
  defs: Array<Pick<CustomFieldDef, "key" | "label" | "type" | "options" | "required">>,
  form: { get(name: string): unknown },
): ValuesResult {
  const values: Record<string, string> = {};
  const errors: string[] = [];

  for (const def of defs) {
    const result = coerceCustomValue(def, form.get(customInputName(def.key)));
    values[def.key] = result.value;
    if (result.error) errors.push(def.label);
  }

  return { values, errors };
}

/** Human-readable value for detail screens; "—" when unanswered. */
export function formatCustomValue(
  def: Pick<CustomFieldDef, "type" | "label" | "key">,
  value: string | null | undefined,
): string {
  const text = String(value ?? "").trim();
  if (!text) return "—";
  if (def.type === "checkbox") return text === "true" ? "Yes" : "No";
  if (def.type === "number") {
    const n = Number(text);
    return Number.isFinite(n)
      ? n.toLocaleString("en-US", { maximumFractionDigits: 6 })
      : text;
  }
  return text;
}

/** Definitions sorted for display, filtered by entity when asked. */
export function sortFields(
  defs: CustomFieldDef[],
  entity?: CustomEntity,
): CustomFieldDef[] {
  return defs
    .filter((def) => (entity ? def.entity === entity : true))
    .sort(
      (a, b) =>
        a.order - b.order ||
        a.label.localeCompare(b.label) ||
        a.createdAt.localeCompare(b.createdAt),
    );
}

/**
 * Applies a submitted value map onto a record's existing answers. Definitions
 * that no longer exist are dropped so deleted fields cannot leak back in.
 */
export function mergeCustomValues(
  defs: Array<Pick<CustomFieldDef, "key">>,
  values: Record<string, string>,
): Record<string, string> {
  const allowed = new Set(defs.map((def) => def.key));
  const merged: Record<string, string> = {};
  for (const [key, value] of Object.entries(values)) {
    if (!allowed.has(key)) continue;
    if (!value) continue;
    merged[key] = value;
  }
  return merged;
}

/** Banner text for `?error=custom&fields=A,B` redirects, or null. */
export function customErrorBanner(fields: string | string[] | undefined): string | null {
  const raw = Array.isArray(fields) ? fields.join(",") : String(fields ?? "");
  const list = raw
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .slice(0, 10);
  if (list.length === 0) return null;
  return `Please check these custom fields: ${list.join(", ")}.`;
}
