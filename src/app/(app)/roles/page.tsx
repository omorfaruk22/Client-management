import { Lock, ShieldCheck, Trash2 } from "lucide-react";
import {
  createRoleAction,
  deleteRoleAction,
  updateRolePermissionsAction,
} from "@/app/actions/team";
import { SubmitButton } from "@/components/forms";
import { Badge, PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { listRoles, listUsers } from "@/lib/repo";
import { ACTIONS, MODULES, can } from "@/lib/permissions";
import type { Role } from "@/lib/types";

export const dynamic = "force-dynamic";

function permissionHint(value: string) {
  return value === "*" ? "full access" : `${value.split(".")[1] ?? ""}`;
}

export default async function RolesPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const actor = await requirePermission("roles.read");
  const params = await searchParams;
  const [roles, users] = await Promise.all([listRoles(), listUsers()]);
  const canWrite = can(actor.permissions, "roles.write");

  const countMembers = (role: Role) =>
    users.filter((user) => user.roleId === role.id).length;

  return (
    <div>
      <PageHeader
        title="Roles & permissions"
        subtitle="Module-level control over who can view, edit and manage each part of the CRM."
      />

      {params.saved === "permissions" ? (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          Permissions saved. Affected teammates see the change on their next request.
        </div>
      ) : null}
      {params.saved === "created" ? (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          Custom role created.
        </div>
      ) : null}
      {params.error ? (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          A role name is required.
        </div>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-2">
        {roles.map((role) => {
          const locked = role.key === "super_admin";
          const editable = canWrite && !locked;
          return (
            <section key={role.id} className="card overflow-hidden">
              <header className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
                <div>
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    {role.name}
                    {role.isSystem ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
                        <ShieldCheck className="h-3 w-3" /> System
                      </span>
                    ) : (
                      <Badge tone={{ label: "Custom", className: "bg-violet-50 text-violet-700 ring-violet-200", dot: "bg-violet-500" }} />
                    )}
                  </h2>
                  <p className="mt-0.5 max-w-md text-xs text-slate-500">{role.description}</p>
                </div>
                <span className="shrink-0 rounded-lg bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-600">
                  {countMembers(role)} {countMembers(role) === 1 ? "member" : "members"}
                </span>
              </header>

              <form action={updateRolePermissionsAction}>
                <input type="hidden" name="id" value={role.id} />
                <div className="grid grid-cols-[1fr_repeat(3,72px)] items-center gap-y-1 px-5 py-3 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                  <span>Module</span>
                  {ACTIONS.map((action) => (
                    <span key={action.key} className="text-center">{action.label}</span>
                  ))}
                </div>
                <div className="divide-y divide-slate-50 px-5 pb-2">
                  {MODULES.map((module) => (
                    <div key={module.key} className="grid grid-cols-[1fr_repeat(3,72px)] items-center py-1.5">
                      <span className="text-sm text-slate-700">{module.label}</span>
                      {ACTIONS.map((action) => {
                        const permission = `${module.key}.${action.key}`;
                        return (
                          <label key={permission} className="flex justify-center">
                            <input
                              type="checkbox"
                              name={`perm:${permission}`}
                              defaultChecked={can(role.permissions, permission)}
                              disabled={!editable}
                              aria-label={`${role.name}: ${permission}`}
                              className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-200 disabled:opacity-40"
                            />
                          </label>
                        );
                      })}
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-5 py-3">
                  <span className="text-[11px] text-slate-400">
                    {locked
                      ? "Super Admin always has full access."
                      : role.permissions.includes("*")
                        ? permissionHint("*")
                        : `${role.permissions.length} permissions granted`}
                  </span>
                  <div className="flex items-center gap-2">
                    {editable ? <SubmitButton className="btn-secondary">Save permissions</SubmitButton> : null}
                    {canWrite && !role.isSystem ? (
                      <button
                        type="submit"
                        formAction={deleteRoleAction}
                        className="rounded-lg p-1.5 text-slate-300 hover:bg-rose-50 hover:text-rose-500"
                        aria-label={`Delete ${role.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    ) : null}
                  </div>
                </div>
                {!editable ? (
                  <p className="flex items-center gap-1.5 border-t border-slate-100 bg-slate-50/60 px-5 py-2 text-[11px] text-slate-500">
                    <Lock className="h-3 w-3" />
                    {canWrite ? "This role is locked to protect access." : "You can view roles but not change them."}
                  </p>
                ) : null}
              </form>
            </section>
          );
        })}

        {canWrite ? (
          <section className="card h-fit p-5">
            <h2 className="text-sm font-semibold text-slate-900">Create a custom role</h2>
            <p className="mt-1 text-xs text-slate-500">
              Useful for hybrid jobs — e.g. a sales lead who also handles invoices.
            </p>
            <form action={createRoleAction} className="mt-4 space-y-3">
              <div>
                <label className="label" htmlFor="role-name">Role name</label>
                <input id="role-name" name="name" required className="input" placeholder="Sales & billing" />
              </div>
              <div>
                <label className="label" htmlFor="role-description">Description</label>
                <input id="role-description" name="description" className="input" placeholder="Owns deals and raises invoices" />
              </div>
              <div className="rounded-xl border border-slate-200">
                {MODULES.map((module) => (
                  <div key={module.key} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-2 last:border-0">
                    <span className="text-xs font-medium text-slate-700">{module.label}</span>
                    <div className="flex gap-3">
                      {ACTIONS.map((action) => (
                        <label key={action.key} className="flex items-center gap-1 text-[11px] text-slate-500">
                          <input
                            type="checkbox"
                            name={`perm:${module.key}.${action.key}`}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-brand-600 focus:ring-brand-200"
                          />
                          {action.label}
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <SubmitButton className="btn-primary w-full justify-center">Create role</SubmitButton>
            </form>
          </section>
        ) : null}
      </div>
    </div>
  );
}
