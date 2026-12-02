import assert from "node:assert/strict";
import test from "node:test";
import {
  CUSTOM_FIELD_LIMIT,
  coerceCustomValue,
  customErrorBanner,
  customInputName,
  formatCustomValue,
  mergeCustomValues,
  normalizeCustomKey,
  parseOptions,
  readCustomValues,
  sortFields,
  validateDefinition,
  type CustomFieldDef,
} from "../src/lib/custom-fields";

const def = (over: Partial<CustomFieldDef> = {}): CustomFieldDef => ({
  id: "cf1",
  userId: "u1",
  entity: "client",
  key: "vat_number",
  label: "VAT number",
  type: "text",
  options: [],
  required: false,
  help: null,
  order: 0,
  createdAt: "2026-12-02T00:00:00.000Z",
  updatedAt: "2026-12-02T00:00:00.000Z",
  ...over,
});

test("keys derived from labels are stable, lowercase and unique-friendly", () => {
  assert.equal(normalizeCustomKey("VAT number"), "vat_number");
  assert.equal(normalizeCustomKey("  Client ID / CUI  "), "client_id_cui");
  assert.equal(normalizeCustomKey("Café — Référence"), "cafe_reference");
  assert.equal(normalizeCustomKey("!!!"), "");
  assert.equal(customInputName("vat_number"), "cf_vat_number");
});

test("definition validation derives the key and rejects impossible shapes", () => {
  const ok = validateDefinition({
    entity: "client",
    label: "VAT number",
    type: "text",
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.value.key, "vat_number");
    assert.equal(ok.value.required, false);
    assert.deepEqual(ok.value.options, []);
  }

  assert.deepEqual(validateDefinition({ entity: "lead", label: "Nope", type: "text" }), {
    ok: false,
    error: "entity",
  });
  assert.deepEqual(validateDefinition({ entity: "client", label: "X", type: "text" }), {
    ok: false,
    error: "label",
  });
  assert.deepEqual(validateDefinition({ entity: "client", label: "Colour", type: "colour" }), {
    ok: false,
    error: "type",
  });
  // A dropdown with fewer than two options is unusable.
  assert.deepEqual(
    validateDefinition({ entity: "client", label: "Tier", type: "select", options: "Gold" }),
    { ok: false, error: "options" },
  );
});

test("dropdown options are trimmed, de-duplicated and capped", () => {
  assert.deepEqual(parseOptions(" Gold , Silver, gold ,, Platinum "), [
    "Gold",
    "Silver",
    "Platinum",
  ]);
  const many = Array.from({ length: 40 }, (_, index) => `Option ${index}`);
  assert.equal(parseOptions(many).length, 20);
});

test("numbers, dates, emails and links are normalised before storage", () => {
  assert.deepEqual(coerceCustomValue({ ...def(), type: "number" }, "1,250.50"), {
    value: "1250.50",
    error: null,
  });
  assert.deepEqual(coerceCustomValue({ ...def(), type: "number" }, "12abc"), {
    value: "",
    error: "number",
  });
  assert.deepEqual(coerceCustomValue({ ...def(), type: "date" }, "2026-02-31"), {
    value: "",
    error: "date",
  });
  assert.deepEqual(coerceCustomValue({ ...def(), type: "date" }, "2026-12-02"), {
    value: "2026-12-02",
    error: null,
  });
  assert.equal(
    coerceCustomValue({ ...def(), type: "email" }, "finance@acme.co").error,
    null,
  );
  assert.equal(
    coerceCustomValue({ ...def(), type: "email" }, "finance@acme").error,
    "email",
  );
  // Links get a scheme so they are always clickable from the detail page.
  assert.deepEqual(coerceCustomValue({ ...def(), type: "url" }, "acme.com/terms"), {
    value: "https://acme.com/terms",
    error: null,
  });
  assert.equal(
    coerceCustomValue({ ...def(), type: "url" }, "not a url").error,
    "url",
  );
});

test("dropdown answers must match an option, case-insensitively", () => {
  const select = { ...def(), type: "select" as const, options: ["Gold", "Silver"] };
  assert.deepEqual(coerceCustomValue(select, "gold"), { value: "Gold", error: null });
  assert.deepEqual(coerceCustomValue(select, "Bronze"), { value: "", error: "option" });
});

test("required fields fail on blanks and on unchecked checkboxes", () => {
  const required = { ...def(), required: true };
  assert.deepEqual(coerceCustomValue(required, "   "), { value: "", error: "required" });
  assert.deepEqual(
    coerceCustomValue({ ...required, type: "checkbox" }, undefined),
    { value: "", error: "required" },
  );
  assert.deepEqual(coerceCustomValue({ ...required, type: "checkbox" }, "on"), {
    value: "true",
    error: null,
  });
  // Optional fields never block a save.
  assert.deepEqual(coerceCustomValue({ ...def(), required: false }, ""), {
    value: "",
    error: null,
  });
});

test("form reading namespaces inputs and reports the labels that failed", () => {
  const defs = [
    def({ key: "vat_number", label: "VAT number", required: true }),
    def({ id: "cf2", key: "tier", label: "Tier", type: "select", options: ["Gold", "Silver"] }),
  ];
  const form = new Map<string, string>([
    ["cf_vat_number", "  "],
    ["cf_tier", "Bronze"],
    ["unrelated", "ignored"],
  ]);

  const { values, errors } = readCustomValues(defs, { get: (name: string) => form.get(name) });
  assert.deepEqual(errors, ["VAT number", "Tier"]);
  assert.deepEqual(values, { vat_number: "", tier: "" });
});

test("merging drops keys with no definition and blank answers", () => {
  const defs = [{ key: "vat_number" }, { key: "tier" }];
  assert.deepEqual(
    mergeCustomValues(defs, { vat_number: "BD123", tier: "", removed: "ghost" }),
    { vat_number: "BD123" },
  );
});

test("values render for humans, including numbers and yes/no", () => {
  assert.equal(formatCustomValue(def({ type: "checkbox" }), "true"), "Yes");
  assert.equal(formatCustomValue(def({ type: "checkbox" }), ""), "—");
  assert.equal(formatCustomValue(def({ type: "number" }), "12500"), "12,500");
  assert.equal(formatCustomValue(def({ type: "text" }), "  BD123 "), "BD123");
  assert.equal(formatCustomValue(def({ type: "date" }), "2026-12-02"), "2026-12-02");
});

test("definitions sort by order then label, and filter by entity", () => {
  const fields = [
    def({ id: "b", key: "b", label: "Beta", order: 1 }),
    def({ id: "a", key: "a", label: "Alpha", order: 0 }),
    def({ id: "p", key: "p", label: "Pipeline", order: 0, entity: "project" }),
  ];
  assert.deepEqual(
    sortFields(fields, "client").map((field) => field.key),
    ["a", "b"],
  );
  assert.deepEqual(
    sortFields(fields).map((field) => field.key),
    ["a", "p", "b"],
  );
});

test("the error banner lists the offending labels only", () => {
  assert.equal(customErrorBanner(undefined), null);
  assert.equal(customErrorBanner(""), null);
  assert.equal(customErrorBanner("VAT number,Tier"), "Please check these custom fields: VAT number, Tier.");
  assert.equal(CUSTOM_FIELD_LIMIT, 25);
});
