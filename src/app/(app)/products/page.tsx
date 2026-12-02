import { Package, Plus } from "lucide-react";
import { createProductAction, deleteProductAction } from "@/app/actions/billing";
import { SubmitButton } from "@/components/forms";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { listProducts } from "@/lib/repo";
import { can } from "@/lib/permissions";
import { formatMoney } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const user = await requirePermission("products.read");
  const params = await searchParams;
  const products = await listProducts();
  const canWrite = can(user.permissions, "products.write");
  const canManage = can(user.permissions, "products.manage");

  return (
    <div>
      <PageHeader
        title="Products & services"
        subtitle="A price list your team can quote from, without inventing numbers."
      />

      {params.error ? (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          A product needs a name.
        </div>
      ) : null}
      {params.saved ? (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          Added to the catalogue.
        </div>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
        <div className="card overflow-hidden">
          {products.length === 0 ? (
            <EmptyState
              icon={<Package className="h-5 w-5" />}
              title="The catalogue is empty"
              description="Add the services you sell so quotations and invoices stay consistent."
            />
          ) : (
            <table className="w-full">
              <thead className="table-head">
                <tr>
                  <th className="px-5 py-3">Name</th>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Unit</th>
                  <th className="px-4 py-3 text-right">Price</th>
                  <th className="px-4 py-3 text-right">Tax</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((product) => (
                  <tr key={product.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3">
                      <p className="text-sm font-medium text-slate-800">{product.name}</p>
                      {product.description ? (
                        <p className="truncate text-xs text-slate-500">{product.description}</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">{product.sku ?? "—"}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">{product.unit}</td>
                    <td className="px-4 py-3 text-right text-sm font-medium tabular-nums text-slate-800">
                      {formatMoney(product.unitPriceCents, user.currency)}
                    </td>
                    <td className="px-4 py-3 text-right text-sm text-slate-600">{product.taxRate}%</td>
                    <td className="pr-4">
                      {canManage ? (
                        <form action={deleteProductAction}>
                          <input type="hidden" name="id" value={product.id} />
                          <button type="submit" className="rounded p-1 text-slate-300 hover:bg-rose-50 hover:text-rose-500" aria-label="Delete product">
                            ×
                          </button>
                        </form>
                      ) : (
                        <Badge tone={{ label: product.active ? "Active" : "Hidden", className: "bg-slate-100 text-slate-600 ring-slate-200", dot: "bg-slate-400" }} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {canWrite ? (
          <section className="card h-fit p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Plus className="h-4 w-4 text-brand-600" /> Add to catalogue
            </h2>
            <form action={createProductAction} className="mt-4 space-y-3">
              <div>
                <label className="label" htmlFor="name">Name</label>
                <input id="name" name="name" required className="input" placeholder="Website design & build" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="price">Price</label>
                  <input id="price" name="price" type="number" min="0" step="0.01" required className="input" placeholder="0.00" />
                </div>
                <div>
                  <label className="label" htmlFor="unit">Unit</label>
                  <input id="unit" name="unit" className="input" placeholder="project" defaultValue="unit" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="sku">SKU</label>
                  <input id="sku" name="sku" className="input" placeholder="SRV-WEB" />
                </div>
                <div>
                  <label className="label" htmlFor="taxRate">Tax %</label>
                  <input id="taxRate" name="taxRate" type="number" min="0" max="100" step="0.5" defaultValue="5" className="input" />
                </div>
              </div>
              <div>
                <label className="label" htmlFor="description">Description</label>
                <textarea id="description" name="description" rows={2} className="input resize-y" placeholder="What the client gets" />
              </div>
              <SubmitButton className="btn-primary w-full justify-center">Add product</SubmitButton>
            </form>
          </section>
        ) : null}
      </div>
    </div>
  );
}
