import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { updateProjectAction } from "@/app/actions/projects";
import { ProjectForm } from "@/components/ProjectForm";
import { PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { clientOptions, customFieldsFor, getProject } from "@/lib/repo";
import { customErrorBanner } from "@/lib/custom-fields";

export const dynamic = "force-dynamic";

export default async function EditProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; fields?: string }>;
}) {
  const user = await requirePermission("projects.write");
  const [{ id }, search] = await Promise.all([params, searchParams]);
  const [project, clients, customFields] = await Promise.all([
    getProject(user.id, id),
    clientOptions(user.id),
    customFieldsFor("project"),
  ]);
  if (!project) notFound();
  const banner =
    search.error === "custom" ? customErrorBanner(search.fields) : null;

  return (
    <div className="mx-auto max-w-3xl">
      <Link
        href={`/projects/${project.id}`}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800"
      >
        <ArrowLeft className="h-4 w-4" /> {project.name}
      </Link>
      <PageHeader title="Edit project" subtitle={project.name} />
      {banner ? (
        <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-100 ring-inset">
          {banner}
        </p>
      ) : null}
      <ProjectForm
        action={updateProjectAction}
        project={project}
        clients={clients}
        customFields={customFields}
        cancelHref={`/projects/${project.id}`}
      />
    </div>
  );
}
