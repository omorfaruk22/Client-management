import assert from "node:assert/strict";
import test from "node:test";
import { conditionMatches } from "../src/lib/automation";
import type { AutomationRule } from "../src/lib/types";

const rule = (overrides: Partial<AutomationRule>): AutomationRule => ({
  id: "r1",
  userId: "u1",
  name: "Test rule",
  trigger: "invoice.created",
  conditionField: "none",
  conditionOperator: "none",
  conditionValue: null,
  actionType: "notify",
  actionValue: "admins",
  enabled: true,
  runCount: 0,
  lastRunAt: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  ...overrides,
});

const context = { recordId: "x", label: "x", amountCents: 6_000_000, priority: "high", status: "new" };

test("a rule without conditions always matches", () => {
  assert.equal(conditionMatches(rule({}), context), true);
});

test("amount gte compares in minor units", () => {
  const gte = rule({ conditionField: "amount", conditionOperator: "gte", conditionValue: "50000" });
  assert.equal(conditionMatches(gte, context), true);
  assert.equal(conditionMatches(gte, { ...context, amountCents: 4_999_999 }), false);
});

test("amount lte compares the other way", () => {
  const lte = rule({ conditionField: "amount", conditionOperator: "lte", conditionValue: "100" });
  assert.equal(conditionMatches(lte, context), false);
  assert.equal(conditionMatches(lte, { ...context, amountCents: 9_900 }), true);
});

test("priority equality is case-insensitive", () => {
  const eq = rule({ conditionField: "priority", conditionOperator: "eq", conditionValue: "HIGH" });
  assert.equal(conditionMatches(eq, context), true);
  assert.equal(conditionMatches(eq, { ...context, priority: "low" }), false);
});

test("status equality and a missing value do not crash", () => {
  const eq = rule({ conditionField: "status", conditionOperator: "eq", conditionValue: "new" });
  assert.equal(conditionMatches(eq, { ...context, status: null }), false);
  assert.equal(conditionMatches(eq, context), true);
});
