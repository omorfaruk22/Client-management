import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { updateProjectAction } from "@/app/actions/projects";
import { ProjectForm } from "@/components/ProjectForm";
import { PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { clientOptions, getProject } from "@/lib/repo";

export const dynamic = "force-dynamic";

export default async function EditProjectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePermission("projects.write");
  const { id } = await params;
  const [project, clients] = await Promise.all([
    getProject(user.id, id),
    clientOptions(user.id),
  ]);
  if (!project) notFound();

  return (
    <div className="mx-auto max-w-3xl">
      <Link
        href={`/projects/${project.id}`}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800"
      >
        <ArrowLeft className="h-4 w-4" /> {project.name}
      </Link>
      <PageHeader title="Edit project" subtitle={project.name} />
      <ProjectForm
        action={updateProjectAction}
        project={project}
        clients={clients}
        cancelHref={`/projects/${project.id}`}
      />
    </div>
  );
}
