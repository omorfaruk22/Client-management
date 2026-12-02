import { Bot, Pause, Play, Trash2, Zap } from "lucide-react";
import {
  createRuleAction,
  deleteRuleAction,
  toggleRuleAction,
} from "@/app/actions/automation";
import { SubmitButton } from "@/components/forms";
import { EmptyState, PageHeader } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import {
  listAutomationRuns,
  listAutomationRules,
  listUsers,
} from "@/lib/repo";
import { can } from "@/lib/permissions";
import { formatDate, relativeTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

const TRIGGERS = [
  { value: "invoice.created", label: "An invoice is created" },
  { value: "invoice.overdue", label: "An invoice goes overdue" },
  { value: "ticket.created", label: "A support ticket is created" },
  { value: "lead.created", label: "A lead is created" },
  { value: "quotation.accepted", label: "A quotation is accepted" },
];

const ACTIONS = [
  { value: "notify", label: "Send a notification" },
  { value: "set_priority", label: "Set the priority" },
  { value: "assign", label: "Assign an owner" },
];

const FIELDS = [
  { value: "none", label: "No condition — always run" },
  { value: "amount", label: "Amount" },
  { value: "priority", label: "Priority" },
  { value: "status", label: "Status" },
];

const SUMMARY: Record<string, string> = {
  notify: "Notify",
  set_priority: "Set priority",
  assign: "Assign",
};

export default async function AutomationPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; deleted?: string; error?: string }>;
}) {
  const user = await requirePermission("automation.read");
  const params = await searchParams;
  const [rules, runs, users] = await Promise.all([
    listAutomationRules(),
    listAutomationRuns(20),
    listUsers(),
  ]);
  const canWrite = can(user.permissions, "automation.write");
  const canManage = can(user.permissions, "automation.manage");
  const activeUsers = users.filter((member) => member.status !== "inactive");

  return (
    <div>
      <PageHeader
        title="Automation"
        subtitle="Small if-this-then-that rules. They notify, assign and re-prioritise — they never move money or delete anything."
      />

      {params.saved ? (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          Rule saved. It runs the next time the trigger fires.
        </div>
      ) : null}
      {params.deleted ? (
        <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
          Rule deleted.
        </div>
      ) : null}
      {params.error ? (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          Give the rule a name.
        </div>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <section className="card overflow-hidden">
            {rules.length === 0 ? (
              <EmptyState
                icon={<Bot className="h-5 w-5" />}
                title="No rules yet"
                description="Start with: when a ticket is created with high priority, notify the admins."
              />
            ) : (
              <ul className="divide-y divide-slate-100">
                {rules.map((rule) => (
                  <li key={rule.id} className="px-5 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                          <Zap className={`h-4 w-4 ${rule.enabled ? "text-amber-500" : "text-slate-300"}`} />
                          {rule.name}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          When {TRIGGERS.find((trigger) => trigger.value === rule.trigger)?.label.toLowerCase() ??
                            rule.trigger}
                          {rule.conditionField !== "none" && rule.conditionValue
                            ? ` · ${rule.conditionField} ${rule.conditionOperator} ${rule.conditionValue}`
                            : ""}
                          {" → "}
                          {SUMMARY[rule.actionType] ?? rule.actionType}
                          {rule.actionValue ? ` (${rule.actionValue})` : ""}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-400">
                          Ran {rule.runCount} time{rule.runCount === 1 ? "" : "s"}
                          {rule.lastRunAt ? ` · last ${relativeTime(rule.lastRunAt)}` : ""}
                          {rule.enabled ? "" : " · paused"}
                        </p>
                      </div>
                      {canWrite ? (
                        <div className="flex items-center gap-1">
                          <form action={toggleRuleAction}>
                            <input type="hidden" name="id" value={rule.id} />
                            <input type="hidden" name="enabled" value={rule.enabled ? "false" : "true"} />
                            <button
                              type="submit"
                              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                              title={rule.enabled ? "Pause rule" : "Enable rule"}
                            >
                              {rule.enabled ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                            </button>
                          </form>
                          {canManage ? (
                            <form action={deleteRuleAction}>
                              <input type="hidden" name="id" value={rule.id} />
                              <button
                                type="submit"
                                className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                title="Delete rule"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </form>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card p-5">
            <h2 className="text-sm font-semibold text-slate-900">Recent runs</h2>
            {runs.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                Nothing has fired yet. Rules run inside the normal request — no queue, no worker.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {runs.map((run) => (
                  <li key={run.id} className="flex items-center justify-between gap-3 py-2 text-xs">
                    <span className="min-w-0 truncate text-slate-600">
                      <span className="font-medium text-slate-800">{run.ruleName}</span> · {run.recordLabel}
                    </span>
                    <span className="shrink-0 text-slate-400">
                      {run.result} · {formatDate(run.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {canWrite ? (
          <section className="card h-fit p-5">
            <h2 className="text-sm font-semibold text-slate-900">New rule</h2>
            <form action={createRuleAction} className="mt-4 space-y-3">
              <div>
                <label className="label" htmlFor="name">Name</label>
                <input id="name" name="name" required className="input" placeholder="Escalate high-priority tickets" />
              </div>
              <div>
                <label className="label" htmlFor="trigger">Trigger</label>
                <select id="trigger" name="trigger" className="input">
                  {TRIGGERS.map((trigger) => (
                    <option key={trigger.value} value={trigger.value}>{trigger.label}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="label" htmlFor="conditionField">Condition</label>
                  <select id="conditionField" name="conditionField" className="input" defaultValue="none">
                    {FIELDS.map((field) => (
                      <option key={field.value} value={field.value}>{field.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="conditionOperator">Check</label>
                  <select id="conditionOperator" name="conditionOperator" className="input" defaultValue="gte">
                    <option value="gte">is at least / is</option>
                    <option value="lte">is at most</option>
                    <option value="eq">equals</option>
                    <option value="none">—</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="label" htmlFor="conditionValue">Value</label>
                <input id="conditionValue" name="conditionValue" className="input" placeholder="50000 or high" />
                <p className="mt-1 text-[11px] text-slate-400">Amounts are in your currency's major unit (Tk).</p>
              </div>
              <div>
                <label className="label" htmlFor="actionType">Then</label>
                <select id="actionType" name="actionType" className="input">
                  {ACTIONS.map((action) => (
                    <option key={action.value} value={action.value}>{action.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="actionValue">Target</label>
                <select id="actionValue" name="actionValue" className="input">
                  <option value="admins">All admins</option>
                  <option value="owner">The record owner</option>
                  {["low", "medium", "high"].map((priority) => (
                    <option key={priority} value={priority}>Priority: {priority}</option>
                  ))}
                  {activeUsers.map((member) => (
                    <option key={member.id} value={member.id}>{member.name}</option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-600">
                <input type="checkbox" name="enabled" defaultChecked className="h-4 w-4 rounded border-slate-300" />
                Enable immediately
              </label>
              <SubmitButton className="btn-primary w-full justify-center">Create rule</SubmitButton>
            </form>
          </section>
        ) : null}
      </div>
    </div>
  );
}
