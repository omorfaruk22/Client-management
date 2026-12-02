"use client";

import { useMemo, useState } from "react";
import { FileUp, Upload } from "lucide-react";
import { cn } from "@/lib/utils";

type Entity = "clients" | "leads";

type Field = { key: string; label: string; required?: boolean };

const FIELDS: Record<Entity, Field[]> = {
  clients: [
    { key: "name", label: "Contact name", required: true },
    { key: "company", label: "Company" },
    { key: "email", label: "Email" },
    { key: "phone", label: "Phone" },
    { key: "website", label: "Website" },
    { key: "address", label: "Address" },
    { key: "status", label: "Status (lead/active/inactive)" },
    { key: "tags", label: "Tags (comma separated)" },
    { key: "notes", label: "Notes" },
  ],
  leads: [
    { key: "name", label: "Contact name", required: true },
    { key: "company", label: "Company" },
    { key: "email", label: "Email" },
    { key: "phone", label: "Phone" },
    { key: "source", label: "Source" },
    { key: "service", label: "Interested service" },
    { key: "value", label: "Estimated value" },
    { key: "priority", label: "Priority (low/medium/high)" },
    { key: "status", label: "Status" },
    { key: "followUpDate", label: "Follow-up date" },
    { key: "notes", label: "Notes" },
  ],
};

/** Small CSV parser: handles quotes, escaped quotes and commas inside fields. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(field.trim());
      field = "";
    } else if (char === "\n") {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") {
      field += char;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }
  return rows.filter((line) => line.some((cell) => cell.length > 0));
}

const guess = (header: string) => {
  const value = header.toLowerCase();
  if (value.includes("mail")) return "email";
  if (value.includes("phone") || value.includes("mobile") || value.includes("contact no")) return "phone";
  if (value.includes("company") || value.includes("organi")) return "company";
  if (value.includes("website") || value.includes("url")) return "website";
  if (value.includes("name")) return "name";
  if (value.includes("value") || value.includes("amount")) return "value";
  if (value.includes("source")) return "source";
  if (value.includes("status")) return "status";
  if (value.includes("note") || value.includes("comment")) return "notes";
  if (value.includes("date")) return "followUpDate";
  return "";
};

export function ImportWizard({ entity: initialEntity }: { entity: Entity }) {
  const [entity, setEntity] = useState<Entity>(initialEntity);
  const [fileName, setFileName] = useState<string | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const fields = FIELDS[entity];

  const readFile = async (file: File) => {
    setError(null);
    const text = await file.text();
    const parsed = parseCsv(text);
    if (parsed.length < 2) {
      setError("The file needs a header row and at least one data row.");
      return;
    }
    const [head, ...rest] = parsed;
    setFileName(file.name);
    setHeaders(head);
    setRows(rest);
    const auto: Record<string, string> = {};
    for (const field of FIELDS[entity]) {
      const match = head.find((header) => guess(header) === field.key);
      auto[field.key] = match ?? "";
    }
    setMapping(auto);
  };

  const preview = useMemo(() => {
    return rows.slice(0, 5).map((row) => {
      const record: Record<string, string> = {};
      for (const field of fields) {
        const header = mapping[field.key];
        record[field.key] = header ? row[headers.indexOf(header)] ?? "" : "";
      }
      return record;
    });
  }, [rows, headers, mapping, fields]);

  const payload = useMemo(() => {
    return rows
      .map((row) => {
        const record: Record<string, string> = {};
        for (const field of fields) {
          const header = mapping[field.key];
          const value = header ? row[headers.indexOf(header)] ?? "" : "";
          if (value) record[field.key] = value;
        }
        return record;
      })
      .filter((record) => Object.keys(record).length > 0);
  }, [rows, headers, mapping, fields]);

  const mappedCount = Object.values(mapping).filter(Boolean).length;

  return (
    <div className="space-y-4">
      <section className="card p-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex rounded-xl bg-slate-100 p-1">
            {(["clients", "leads"] as Entity[]).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => {
                  setEntity(option);
                  setHeaders([]);
                  setRows([]);
                  setFileName(null);
                }}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-sm font-medium capitalize transition",
                  entity === option ? "bg-white text-slate-900 shadow-sm" : "text-slate-600",
                )}
              >
                {option}
              </button>
            ))}
          </div>
          <label className="btn-secondary cursor-pointer">
            <FileUp className="h-4 w-4" /> Choose CSV
            <input
              type="file"
              accept=".csv,text/csv,text/plain"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void readFile(file);
              }}
            />
          </label>
          {fileName ? (
            <span className="text-xs text-slate-500">
              {fileName} · {rows.length} rows
            </span>
          ) : (
            <span className="text-xs text-slate-400">
              Export from Excel/Sheets as CSV. First row must be the header.
            </span>
          )}
        </div>
        {error ? (
          <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>
        ) : null}
      </section>

      {headers.length > 0 ? (
        <section className="card p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Map your columns</h2>
            <span className="text-xs text-slate-400">{mappedCount} of {fields.length} mapped</span>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {fields.map((field) => (
              <div key={field.key}>
                <label className="label" htmlFor={`map-${field.key}`}>
                  {field.label}
                  {field.required ? " *" : ""}
                </label>
                <select
                  id={`map-${field.key}`}
                  value={mapping[field.key] ?? ""}
                  onChange={(event) =>
                    setMapping((current) => ({ ...current, [field.key]: event.target.value }))
                  }
                  className="input"
                >
                  <option value="">— not mapped —</option>
                  {headers.map((header) => (
                    <option key={header} value={header}>
                      {header}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 uppercase">
                <tr>
                  {fields.filter((field) => mapping[field.key]).map((field) => (
                    <th key={field.key} className="px-2 py-1.5 font-semibold">{field.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {preview.map((record, index) => (
                  <tr key={index}>
                    {fields.filter((field) => mapping[field.key]).map((field) => (
                      <td key={field.key} className="px-2 py-1.5 text-slate-600">
                        {record[field.key] || "—"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      <form action="/api/import" method="post" className="flex items-center justify-end gap-2">
        <input type="hidden" name="entity" value={entity} />
        <input type="hidden" name="rows" value={JSON.stringify(payload)} />
        <button type="submit" className="btn-primary" disabled={payload.length === 0 || !mapping.name}>
          <Upload className="h-4 w-4" /> Import {payload.length} {entity}
        </button>
      </form>
      {!mapping.name && headers.length > 0 ? (
        <p className="text-right text-xs text-rose-600">Map the name column before importing.</p>
      ) : null}
    </div>
  );
}
