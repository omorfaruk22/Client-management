import Link from "next/link";
import { Search } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { globalSearch } from "@/lib/repo";
import { can } from "@/lib/permissions";

export const dynamic = "force-dynamic";

const TYPES = ["Client", "Lead", "Deal", "Quotation", "Invoice", "Project", "Ticket"];

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const query = (params.q ?? "").trim();
  const hits = query ? await globalSearch(query) : [];

  const readable = hits.filter((hit) => {
    const map: Record<string, string> = {
      Client: "clients.read",
      Lead: "leads.read",
      Deal: "deals.read",
      Quotation: "quotations.read",
      Invoice: "invoices.read",
      Project: "projects.read",
      Ticket: "support.read",
    };
    return can(user.permissions, map[hit.type]);
  });

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Search" subtitle="One box across clients, leads, deals, quotations, invoices, projects and tickets." />

      <form action="/search" className="card flex items-center gap-2 p-3">
        <Search className="ml-1 h-4 w-4 text-slate-400" />
        <input
          name="q"
          defaultValue={query}
          autoFocus
          className="w-full bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400"
          placeholder="Search anything — client, invoice number, deal, ticket…"
        />
        <button type="submit" className="btn-secondary">Search</button>
      </form>

      {query.length >= 2 ? (
        readable.length === 0 ? (
          <p className="mt-6 text-sm text-slate-500">Nothing matched “{query}”.</p>
        ) : (
          <ul className="mt-4 space-y-1.5">
            {readable.map((hit) => (
              <li key={`${hit.type}-${hit.id}`}>
                <Link
                  href={hit.href}
                  className="card flex items-center justify-between px-4 py-3 hover:border-brand-300"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-slate-800">{hit.title}</span>
                    <span className="block truncate text-xs text-slate-500">{hit.subtitle}</span>
                  </span>
                  <span className="ml-3 shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
                    {hit.type}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )
      ) : (
        <p className="mt-6 text-sm text-slate-500">
          Type at least two characters. Indexed types: {TYPES.join(", ")}.
        </p>
      )}
    </div>
  );
}
