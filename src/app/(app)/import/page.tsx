import Link from "next/link";
import { Import as ImportIcon } from "lucide-react";
import { ImportWizard } from "@/components/ImportWizard";
import { PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";

export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  permission: "Your role cannot import this record type.",
  payload: "The uploaded data could not be read — try exporting the CSV again.",
  empty: "No rows to import.",
  "too-many": "Import at most 500 rows per file.",
};

export default async function ImportPage({
  searchParams,
}: {
  searchParams: Promise<{ created?: string; skipped?: string; entity?: string; error?: string }>;
}) {
  await requirePermission("clients.write");
  const params = await searchParams;

  return (
    <div>
      <PageHeader
        title="Import"
        subtitle="Bring clients or leads in from a spreadsheet. Columns are mapped by hand, duplicates are skipped."
        action={
          <Link href="/clients" className="btn-secondary">
            <ImportIcon className="h-4 w-4" /> Clients
          </Link>
        }
      />

      {params.error ? (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {ERRORS[params.error] ?? "Import failed."}
        </div>
      ) : null}

      {params.created ? (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          Imported {params.created} {params.entity}
          {params.skipped && params.skipped !== "0" ? ` · skipped ${params.skipped} duplicates` : ""}.
        </div>
      ) : null}

      <ImportWizard entity="clients" />

      <section className="card mt-5 p-5 text-sm text-slate-600">
        <h2 className="text-sm font-semibold text-slate-900">How duplicates are handled</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">
          <li>A row is skipped when its email or name already exists (case-insensitive).</li>
          <li>Rows without a name are skipped.</li>
          <li>Everything imported is written to the audit log with the counts.</li>
          <li>Money columns are read as major units (e.g. 250000 = ৳2,50,000) and stored in minor units.</li>
        </ul>
      </section>
    </div>
  );
}
