import Link from "next/link";
import { ArrowLeft, Users } from "lucide-react";
import { createProjectAction } from "@/app/actions/projects";
import { ProjectForm } from "@/components/ProjectForm";
import { EmptyState, PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { clientOptions, customFieldsFor } from "@/lib/repo";
import { customErrorBanner } from "@/lib/custom-fields";

export const dynamic = "force-dynamic";

export default async function NewProjectPage({
  searchParams,
}: {
  searchParams: Promise<{ clientId?: string; error?: string; fields?: string }>;
}) {
  const user = await requirePermission("projects.write");
  const [clients, params, customFields] = await Promise.all([
    clientOptions(user.id),
    searchParams,
    customFieldsFor("project"),
  ]);
  const banner =
    params.error === "custom" ? customErrorBanner(params.fields) : null;

  return (
    <div className="mx-auto max-w-3xl">
      <Link
        href="/projects"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800"
      >
        <ArrowLeft className="h-4 w-4" /> Projects
      </Link>
      <PageHeader
        title="New project"
        subtitle="Give the work a home, a budget and a deadline."
      />
      {banner ? (
        <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-100 ring-inset">
          {banner}
        </p>
      ) : null}
      {clients.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title="You need a client first"
            description="Projects belong to a client. Add one and come back."
            action={
              <Link href="/clients/new" className="btn-primary">
                Add a client
              </Link>
            }
          />
        </div>
      ) : (
        <ProjectForm
          action={createProjectAction}
          clients={clients}
          defaultClientId={params.clientId}
          customFields={customFields}
          cancelHref="/projects"
        />
      )}
    </div>
  );
}
