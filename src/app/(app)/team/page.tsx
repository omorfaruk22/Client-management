import { UserPlus } from "lucide-react";
import {
  inviteUserAction,
  setUserRoleAction,
  setUserStatusAction,
} from "@/app/actions/team";
import { AutoForm, InlineSelect, SubmitButton } from "@/components/forms";
import { Avatar, Badge, PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { listRoles, listUsers } from "@/lib/repo";
import { can } from "@/lib/permissions";
import { formatDate, relativeTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function TeamPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const actor = await requirePermission("users.read");
  const params = await searchParams;
  const [users, roles] = await Promise.all([listUsers(), listRoles()]);
  const canWrite = can(actor.permissions, "users.write");

  const error =
    params.error === "taken"
      ? "That email already belongs to a teammate."
      : params.error === "password"
        ? "Passwords need at least 8 characters."
        : params.error === "self"
          ? "You cannot deactivate your own account."
          : params.error
            ? "Name and email are required."
            : null;

  return (
    <div>
      <PageHeader
        title="Team"
        subtitle="Everyone in the workspace, the role they hold and their access status."
      />

      {error ? (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      ) : null}
      {params.saved === "invited" ? (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          Teammate added — share the password with them so they can sign in.
        </div>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <section className="card overflow-hidden">
          <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">
              {users.length} {users.length === 1 ? "person" : "people"}
            </h2>
            <span className="text-xs text-slate-400">{roles.length} roles available</span>
          </header>
          <table className="w-full">
            <thead className="table-head">
              <tr>
                <th className="px-5 py-3">Teammate</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Last sign-in</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((member) => (
                <tr key={member.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2.5">
                      <Avatar name={member.name} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-800">
                          {member.name}
                          {member.id === actor.id ? (
                            <span className="ml-1.5 text-[11px] font-normal text-slate-400">you</span>
                          ) : null}
                        </p>
                        <p className="truncate text-xs text-slate-500">{member.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {canWrite ? (
                      <AutoForm action={setUserRoleAction}>
                        <input type="hidden" name="id" value={member.id} />
                        <InlineSelect
                          name="roleId"
                          defaultValue={member.roleId ?? ""}
                          options={[
                            { value: "", label: "Unassigned" },
                            ...roles.map((role) => ({ value: role.id, label: role.name })),
                          ]}
                        />
                      </AutoForm>
                    ) : (
                      <Badge tone={{ label: member.roleName, className: "bg-slate-100 text-slate-700 ring-slate-200", dot: "bg-slate-400" }} />
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {member.lastLoginAt ? relativeTime(member.lastLoginAt) : `Joined ${formatDate(member.createdAt)}`}
                  </td>
                  <td className="px-4 py-3">
                    {canWrite && member.id !== actor.id ? (
                      <AutoForm action={setUserStatusAction}>
                        <input type="hidden" name="id" value={member.id} />
                        <input type="hidden" name="status" value={member.status === "active" ? "inactive" : "active"} />
                        <button
                          type="submit"
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ${
                            member.status === "active"
                              ? "bg-emerald-50 text-emerald-700 ring-emerald-200 hover:bg-emerald-100"
                              : "bg-slate-100 text-slate-600 ring-slate-200 hover:bg-slate-200"
                          }`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${member.status === "active" ? "bg-emerald-500" : "bg-slate-400"}`} />
                          {member.status === "active" ? "Active" : "Inactive"}
                        </button>
                      </AutoForm>
                    ) : (
                      <span className="text-[11px] font-semibold text-emerald-600">Active</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {canWrite ? (
          <section className="card h-fit p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <UserPlus className="h-4 w-4 text-brand-600" /> Add a teammate
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Create the account here, then share the password privately.
            </p>
            <form action={inviteUserAction} className="mt-4 space-y-3">
              <div>
                <label className="label" htmlFor="name">Full name</label>
                <input id="name" name="name" required className="input" placeholder="Nusrat Jahan" />
              </div>
              <div>
                <label className="label" htmlFor="email">Work email</label>
                <input id="email" name="email" type="email" required className="input" placeholder="name@company.com" />
              </div>
              <div>
                <label className="label" htmlFor="password">Temporary password</label>
                <input id="password" name="password" type="text" required minLength={8} className="input" placeholder="at least 8 characters" />
              </div>
              <div>
                <label className="label" htmlFor="roleId">Role</label>
                <select id="roleId" name="roleId" className="input" defaultValue={roles[0]?.id ?? ""}>
                  {roles.map((role) => (
                    <option key={role.id} value={role.id}>{role.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="department">Department</label>
                <input id="department" name="department" className="input" placeholder="Sales" />
              </div>
              <SubmitButton className="btn-primary w-full justify-center">Add teammate</SubmitButton>
            </form>
          </section>
        ) : null}
      </div>
    </div>
  );
}
