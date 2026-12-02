import Link from "next/link";
import { BookOpen, Plus } from "lucide-react";
import { createArticleAction } from "@/app/actions/communications";
import { SearchBox, SubmitButton } from "@/components/forms";
import { EmptyState, PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { listArticles } from "@/lib/repo";
import { can } from "@/lib/permissions";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

const CATEGORIES = ["General", "Billing", "Onboarding", "Technical", "Process"];

export default async function KnowledgePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; error?: string }>;
}) {
  const user = await requirePermission("kb.read");
  const params = await searchParams;
  const articles = await listArticles({ search: params.q });
  const canWrite = can(user.permissions, "kb.write");

  return (
    <div>
      <PageHeader
        title="Knowledge base"
        subtitle="Answers your team (and eventually your clients) can reuse instead of asking again."
        action={<SearchBox placeholder="Search articles…" className="w-full sm:w-64" />}
      />

      {params.error ? (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          An article needs a title and a body.
        </div>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
        <div className="space-y-3">
          {articles.length === 0 ? (
            <div className="card">
              <EmptyState
                icon={<BookOpen className="h-5 w-5" />}
                title="No articles yet"
                description="Write down the answers you keep repeating — billing terms, onboarding steps, how-tos."
              />
            </div>
          ) : (
            articles.map((article) => (
              <Link
                key={article.id}
                href={`/knowledge/${article.slug}`}
                className="card block p-4 hover:border-brand-300"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{article.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{article.body}</p>
                  </div>
                  <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
                    {article.category}
                  </span>
                </div>
                <p className="mt-2 text-[11px] text-slate-400">
                  Updated {formatDate(article.updatedAt)} · {article.views} views
                  {article.published ? "" : " · draft"}
                </p>
              </Link>
            ))
          )}
        </div>

        {canWrite ? (
          <section className="card h-fit p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Plus className="h-4 w-4 text-brand-600" /> New article
            </h2>
            <form action={createArticleAction} className="mt-4 space-y-3">
              <div>
                <label className="label" htmlFor="title">Title</label>
                <input id="title" name="title" required className="input" placeholder="How we handle partial payments" />
              </div>
              <div>
                <label className="label" htmlFor="category">Category</label>
                <select id="category" name="category" className="input" defaultValue="General">
                  {CATEGORIES.map((category) => (
                    <option key={category} value={category}>{category}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="body">Body</label>
                <textarea id="body" name="body" rows={8} required className="input resize-y" placeholder="Explain it the way you would to a new teammate." />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-600">
                <input type="checkbox" name="published" defaultChecked className="h-4 w-4 rounded border-slate-300" />
                Publish immediately
              </label>
              <SubmitButton className="btn-primary w-full justify-center">Save article</SubmitButton>
            </form>
          </section>
        ) : null}
      </div>
    </div>
  );
}
