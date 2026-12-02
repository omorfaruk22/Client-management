import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Trash2 } from "lucide-react";
import {
  deleteArticleAction,
  updateArticleAction,
} from "@/app/actions/communications";
import { SubmitButton } from "@/components/forms";
import { PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { getArticle, incrementArticleViews } from "@/lib/repo";
import { can } from "@/lib/permissions";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function ArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const user = await requirePermission("kb.read");
  const { slug } = await params;
  const article = await getArticle(slug);
  if (!article) notFound();

  const canWrite = can(user.permissions, "kb.write");
  const canManage = can(user.permissions, "kb.manage");
  if (!canWrite) await incrementArticleViews(article.id);

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/knowledge" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> Knowledge base
      </Link>

      <PageHeader
        title={article.title}
        subtitle={`${article.category} · updated ${formatDate(article.updatedAt)} · ${article.views} views`}
      />

      {canWrite ? (
        <form action={updateArticleAction} className="space-y-4">
          <input type="hidden" name="id" value={article.id} />
          <section className="card space-y-3 p-5">
            <div>
              <label className="label" htmlFor="title">Title</label>
              <input id="title" name="title" defaultValue={article.title} className="input" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="category">Category</label>
                <input id="category" name="category" defaultValue={article.category} className="input" />
              </div>
              <label className="mt-6 flex items-center gap-2 text-sm text-slate-600">
                <input type="checkbox" name="published" defaultChecked={article.published} className="h-4 w-4 rounded border-slate-300" />
                Published
              </label>
            </div>
            <div>
              <label className="label" htmlFor="body">Body</label>
              <textarea id="body" name="body" rows={14} defaultValue={article.body} className="input resize-y font-mono text-[13px]" />
            </div>
          </section>
          <div className="flex items-center justify-between">
            <SubmitButton>Save article</SubmitButton>
            {canManage ? (
              <button
                type="submit"
                formAction={deleteArticleAction}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="h-4 w-4" /> Delete
              </button>
            ) : null}
          </div>
        </form>
      ) : (
        <article className="card p-6 text-sm leading-relaxed whitespace-pre-line text-slate-700">
          {article.body}
        </article>
      )}
    </div>
  );
}
