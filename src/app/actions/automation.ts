"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission, requireUser } from "@/lib/auth";
import {
  createAutomationRule,
  deleteAutomationRule,
  listUsers,
  logAudit,
  markAllNotificationsRead,
  updateAutomationRule,
} from "@/lib/repo";
import type { AutomationAction, AutomationRule, AutomationTrigger } from "@/lib/types";

const TRIGGERS: AutomationTrigger[] = [
  "invoice.created",
  "invoice.overdue",
  "ticket.created",
  "lead.created",
  "quotation.accepted",
];
const ACTIONS: AutomationAction[] = ["notify", "set_priority", "assign"];
const FIELDS: AutomationRule["conditionField"][] = ["none", "amount", "priority", "status"];

export async function createRuleAction(form: FormData) {
  const user = await requirePermission("automation.write");
  const name = String(form.get("name") ?? "").trim();
  if (!name) redirect("/automation?error=name");

  const trigger = String(form.get("trigger") ?? "") as AutomationTrigger;
  const actionType = String(form.get("actionType") ?? "") as AutomationAction;
  const conditionField = String(form.get("conditionField") ?? "none") as AutomationRule["conditionField"];
  const conditionOperator = String(form.get("conditionOperator") ?? "none") as AutomationRule["conditionOperator"];

  const rule = await createAutomationRule(user.id, {
    name,
    trigger: TRIGGERS.includes(trigger) ? trigger : "invoice.created",
    conditionField: FIELDS.includes(conditionField) ? conditionField : "none",
    conditionOperator: conditionField === "none" ? "none" : conditionOperator,
    conditionValue: conditionField === "none" ? null : String(form.get("conditionValue") ?? "").trim() || null,
    actionType: ACTIONS.includes(actionType) ? actionType : "notify",
    actionValue: String(form.get("actionValue") ?? "").trim() || null,
    enabled: form.get("enabled") !== "off",
  });

  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "automation",
    action: "create",
    recordId: rule.id,
    message: `Created rule “${rule.name}” for ${rule.trigger}`,
  });
  revalidatePath("/", "layout");
  redirect("/automation?saved=1");
}

export async function toggleRuleAction(form: FormData) {
  const user = await requirePermission("automation.write");
  const ruleId = String(form.get("id") ?? "");
  const enabled = form.get("enabled") === "true";
  const rule = await updateAutomationRule(ruleId, { enabled });
  if (rule) {
    await logAudit({
      userId: user.id,
      userName: user.name,
      module: "automation",
      action: "update",
      recordId: ruleId,
      message: `${enabled ? "Enabled" : "Paused"} rule “${rule.name}”`,
    });
  }
  revalidatePath("/automation");
  redirect("/automation");
}

export async function deleteRuleAction(form: FormData) {
  const user = await requirePermission("automation.manage");
  const ruleId = String(form.get("id") ?? "");
  await deleteAutomationRule(ruleId);
  await logAudit({
    userId: user.id,
    userName: user.name,
    module: "automation",
    action: "delete",
    recordId: ruleId,
    message: "Deleted an automation rule",
  });
  revalidatePath("/automation");
  redirect("/automation?deleted=1");
}

/** Kept so the rule form can list assignable teammates server-side. */
export async function automationAssignees() {
  await requirePermission("automation.read");
  return listUsers();
}

export async function markNotificationsReadAction() {
  const user = await requireUser();
  await markAllNotificationsRead(user.id);
  revalidatePath("/", "layout");
  redirect("/notifications");
}
