import type { AutomationRule } from "./types";

export type AutomationContext = {
  recordId: string;
  label: string;
  href?: string | null;
  amountCents?: number | null;
  priority?: string | null;
  status?: string | null;
  ownerId?: string | null;
};

/** Pure condition evaluation so the rules can be unit-tested without a store. */
export function conditionMatches(rule: AutomationRule, context: AutomationContext) {
  if (rule.conditionField === "none" || rule.conditionOperator === "none" || !rule.conditionValue) {
    return true;
  }
  if (rule.conditionField === "amount") {
    const limit = Number.parseFloat(rule.conditionValue);
    if (!Number.isFinite(limit) || context.amountCents == null) return false;
    const cents = Math.round(limit * 100);
    return rule.conditionOperator === "gte"
      ? context.amountCents >= cents
      : context.amountCents <= cents;
  }
  const actual = String(
    rule.conditionField === "priority" ? context.priority ?? "" : context.status ?? "",
  ).toLowerCase();
  const expected = rule.conditionValue.toLowerCase();
  if (rule.conditionOperator === "eq") return actual === expected;
  if (rule.conditionOperator === "gte") return actual >= expected;
  return actual <= expected;
}
