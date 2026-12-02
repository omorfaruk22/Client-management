import Link from "next/link";
import { ArrowLeft, Users } from "lucide-react";
import { createProjectAction } from "@/app/actions/projects";
import { ProjectForm } from "@/components/ProjectForm";
import { EmptyState, PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { clientOptions } from "@/lib/repo";

export const dynamic = "force-dynamic";

export default async function NewProjectPage({
  searchParams,
}: {
  searchParams: Promise<{ clientId?: string }>;
}) {
  const user = await requirePermission("projects.write");
  const [clients, params] = await Promise.all([
    clientOptions(user.id),
    searchParams,
  ]);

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
          cancelHref="/projects"
        />
      )}
    </div>
  );
}
