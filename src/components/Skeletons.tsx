import { cn } from "@/lib/utils";

/**
 * Placeholder blocks used by the route-level `loading.tsx` files.
 *
 * Server-rendered pages here are all `force-dynamic`, so a navigation used to
 * leave the previous screen frozen until the RSC payload arrived. A loading
 * boundary renders the moment the router starts the transition, and Next also
 * prefetches the boundary for `<Link>`s pointing at dynamic routes, which makes
 * the switch feel instant even when the data query behind it is slow.
 */

function Bar({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-md bg-slate-200/80", className)} />;
}

function Card({ children, className }: { children?: React.ReactNode; className?: string }) {
  return <div className={cn("card p-5", className)}>{children}</div>;
}

/** Mirrors PageHeader + a stat row + a list card, the shape most pages share. */
export function PageSkeleton({
  stats = 4,
  rows = 6,
}: {
  stats?: number;
  rows?: number;
}) {
  return (
    <div aria-busy="true" aria-live="polite" className="space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-2">
          <Bar className="h-7 w-52" />
          <Bar className="h-3.5 w-72" />
        </div>
        <Bar className="h-10 w-32 rounded-xl" />
      </div>

      {stats > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: stats }).map((_, index) => (
            <Card key={index} className="flex items-start justify-between">
              <div className="space-y-3">
                <Bar className="h-3 w-24" />
                <Bar className="h-6 w-20" />
                <Bar className="h-3 w-16" />
              </div>
              <Bar className="h-10 w-10 rounded-xl" />
            </Card>
          ))}
        </div>
      ) : null}

      <Card className="p-0">
        <div className="border-b border-slate-100 px-5 py-4">
          <Bar className="h-4 w-36" />
        </div>
        <div className="divide-y divide-slate-100">
          {Array.from({ length: rows }).map((_, index) => (
            <div key={index} className="flex items-center gap-4 px-5 py-4">
              <Bar className="h-9 w-9 rounded-full" />
              <div className="flex-1 space-y-2">
                <Bar className="h-3.5 w-1/3" />
                <Bar className="h-3 w-1/4" />
              </div>
              <Bar className="hidden h-6 w-20 rounded-full sm:block" />
              <Bar className="h-3.5 w-16" />
            </div>
          ))}
        </div>
      </Card>

      <span className="sr-only">Loading…</span>
    </div>
  );
}

/** Detail pages: a title, a two-column body with summary cards. */
export function DetailSkeleton() {
  return (
    <div aria-busy="true" aria-live="polite" className="space-y-6">
      <div className="space-y-2">
        <Bar className="h-3 w-24" />
        <Bar className="h-7 w-64" />
        <Bar className="h-3.5 w-80" />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="space-y-3">
            <Bar className="h-4 w-40" />
            {Array.from({ length: 5 }).map((_, index) => (
              <Bar key={index} className="h-3.5 w-full" />
            ))}
          </Card>
          <Card className="space-y-3">
            <Bar className="h-4 w-32" />
            {Array.from({ length: 3 }).map((_, index) => (
              <Bar key={index} className="h-3.5 w-5/6" />
            ))}
          </Card>
        </div>
        <div className="space-y-6">
          {Array.from({ length: 3 }).map((_, index) => (
            <Card key={index} className="space-y-3">
              <Bar className="h-3 w-20" />
              <Bar className="h-5 w-28" />
            </Card>
          ))}
        </div>
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}

/** Form pages: labelled fields in a single column. */
export function FormSkeleton({ fields = 7 }: { fields?: number }) {
  return (
    <div aria-busy="true" aria-live="polite" className="space-y-6">
      <div className="space-y-2">
        <Bar className="h-7 w-48" />
        <Bar className="h-3.5 w-72" />
      </div>
      <Card className="space-y-5">
        {Array.from({ length: fields }).map((_, index) => (
          <div key={index} className="space-y-2">
            <Bar className="h-3 w-28" />
            <Bar className="h-10 w-full rounded-xl" />
          </div>
        ))}
        <div className="flex justify-end gap-3 pt-2">
          <Bar className="h-10 w-24 rounded-xl" />
          <Bar className="h-10 w-32 rounded-xl" />
        </div>
      </Card>
      <span className="sr-only">Loading…</span>
    </div>
  );
}
