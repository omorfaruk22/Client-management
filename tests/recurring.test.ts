import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_DUE_PER_RUN,
  advanceScheduleDate,
  buildInvoiceDraft,
  dueIssueDates,
  initialNextRun,
  intervalLabel,
  invoiceDueDate,
  isISODate,
  isInterval,
  scheduleSubtotalCents,
  scheduleSummary,
  validateSchedule,
  type RecurringSchedule,
} from "../src/lib/recurring";

const schedule = (over: Partial<RecurringSchedule> = {}): RecurringSchedule => ({
  id: "s1",
  userId: "u1",
  clientId: "c1",
  projectId: null,
  name: "Monthly retainer",
  interval: "monthly",
  startDate: "2026-01-31",
  nextRunDate: "2026-01-31",
  dueInDays: 14,
  items: [{ description: "Retainer", quantity: 1, unitPriceCents: 150000 }],
  taxRate: 0,
  notes: null,
  emailClient: false,
  status: "active",
  occurrences: 0,
  maxOccurrences: null,
  lastRunAt: null,
  lastInvoiceId: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  ...over,
});

test("iso dates and intervals are validated, not guessed", () => {
  assert.equal(isISODate("2026-12-02"), true);
  assert.equal(isISODate("2026-02-31"), false);
  assert.equal(isISODate("02-12-2026"), false);
  assert.equal(isInterval("monthly"), true);
  assert.equal(isInterval("fortnightly"), false);
  assert.equal(intervalLabel("quarterly"), "Every quarter");
});

test("monthly schedules stay anchored on their billing day", () => {
  const jan31 = { startDate: "2026-01-31", interval: "monthly" as const };
  assert.equal(advanceScheduleDate(jan31, "2026-01-31"), "2026-02-28");
  assert.equal(advanceScheduleDate(jan31, "2026-02-28"), "2026-03-31");
  assert.equal(advanceScheduleDate(jan31, "2026-03-31"), "2026-04-30");

  const jan15 = { startDate: "2026-01-15", interval: "monthly" as const };
  assert.equal(advanceScheduleDate(jan15, "2026-01-15"), "2026-02-15");
  assert.equal(advanceScheduleDate(jan15, "2026-12-15"), "2027-01-15");
});

test("weekly, quarterly and yearly steps land on the right day", () => {
  assert.equal(
    advanceScheduleDate({ startDate: "2026-12-28", interval: "weekly" }, "2026-12-28"),
    "2027-01-04",
  );
  assert.equal(
    advanceScheduleDate({ startDate: "2026-01-31", interval: "quarterly" }, "2026-01-31"),
    "2026-04-30",
  );
  // A leap-day yearly retainer falls back to 28 Feb and recovers on the next leap year.
  assert.equal(
    advanceScheduleDate({ startDate: "2024-02-29", interval: "yearly" }, "2024-02-29"),
    "2025-02-28",
  );
});

test("due dates follow the invoice issue date and are clamped to 0–90 days", () => {
  assert.equal(invoiceDueDate("2026-01-31", 14), "2026-02-14");
  assert.equal(invoiceDueDate("2026-12-25", 14), "2027-01-08");
  assert.equal(invoiceDueDate("2026-01-31", -5), "2026-01-31");
  assert.equal(invoiceDueDate("2026-01-31", 400), "2026-05-01");
});

test("only active schedules are due, and catch-up is bounded", () => {
  const active = schedule({ nextRunDate: "2026-01-31" });
  assert.deepEqual(dueIssueDates(active, "2026-03-05"), ["2026-01-31", "2026-02-28"]);
  assert.deepEqual(dueIssueDates(active, "2026-01-30"), []);
  assert.deepEqual(dueIssueDates(schedule({ status: "paused" }), "2027-01-01"), []);

  // Two years behind must not create two years of invoices in one run.
  const backlog = dueIssueDates(active, "2028-06-01");
  assert.equal(backlog.length, MAX_DUE_PER_RUN);
  assert.equal(backlog[0], "2026-01-31");
});

test("an occurrence limit stops the schedule mid-run", () => {
  const capped = schedule({ nextRunDate: "2026-01-31", maxOccurrences: 2 });
  assert.deepEqual(dueIssueDates(capped, "2026-12-31"), ["2026-01-31", "2026-02-28"]);

  const nearlyDone = schedule({ nextRunDate: "2026-01-31", occurrences: 1, maxOccurrences: 2 });
  assert.deepEqual(dueIssueDates(nearlyDone, "2026-12-31"), ["2026-01-31"]);
});

test("a new schedule never bills the past; it starts today instead", () => {
  assert.equal(initialNextRun("2026-01-01", "2026-12-02"), "2026-12-02");
  assert.equal(initialNextRun("2026-12-02", "2026-12-02"), "2026-12-02");
  assert.equal(initialNextRun("2027-01-01", "2026-12-02"), "2027-01-01");
});

test("form input is validated and normalised", () => {
  const ok = validateSchedule({
    name: "  Retainer  ",
    clientId: "c1",
    interval: "monthly",
    startDate: "2026-12-02",
    dueInDays: "30",
    items: [
      { description: " Retainer ", quantity: "1", unitPriceCents: "150000" },
      { description: "   ", quantity: "1", unitPriceCents: "0" },
    ],
    taxRate: "7.5",
    emailClient: true,
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.value.name, "Retainer");
    assert.equal(ok.value.items.length, 1);
    assert.equal(ok.value.dueInDays, 30);
    assert.equal(ok.value.taxRate, 7.5);
    assert.equal(ok.value.emailClient, true);
    assert.equal(ok.value.maxOccurrences, null);
  }

  assert.deepEqual(validateSchedule({ name: "R", clientId: "c1", interval: "monthly", startDate: "2026-12-02", items: [{ description: "x" }] }), { ok: false, error: "name" });
  assert.deepEqual(
    validateSchedule({ name: "Retainer", clientId: "", interval: "monthly", startDate: "2026-12-02", items: [{ description: "x" }] }),
    { ok: false, error: "client" },
  );
  assert.deepEqual(
    validateSchedule({ name: "Retainer", clientId: "c1", interval: "daily", startDate: "2026-12-02", items: [{ description: "x" }] }),
    { ok: false, error: "interval" },
  );
  assert.deepEqual(
    validateSchedule({ name: "Retainer", clientId: "c1", interval: "monthly", startDate: "2026-02-31", items: [{ description: "x" }] }),
    { ok: false, error: "date" },
  );
  assert.deepEqual(
    validateSchedule({ name: "Retainer", clientId: "c1", interval: "monthly", startDate: "2026-12-02", items: [{ description: "  " }] }),
    { ok: false, error: "items" },
  );
  assert.deepEqual(
    validateSchedule({
      name: "Retainer",
      clientId: "c1",
      interval: "monthly",
      startDate: "2026-12-02",
      items: [{ description: "Line", quantity: "0" }],
    }),
    { ok: false, error: "quantity" },
  );
});

test("an invoice draft carries the right dates, lines and totals", () => {
  const draft = buildInvoiceDraft(
    { clientId: "c1", projectId: "p1", items: [{ description: "Retainer", quantity: 1, unitPriceCents: 150000 }], taxRate: 5, notes: "Net 14", dueInDays: 14 },
    "2026-01-31",
  );
  assert.equal(draft.issueDate, "2026-01-31");
  assert.equal(draft.dueDate, "2026-02-14");
  assert.equal(draft.taxRate, 5);
  assert.equal(draft.notes, "Net 14");
  assert.deepEqual(draft.items, [{ description: "Retainer", quantity: 1, unitPriceCents: 150000 }]);
  assert.equal(scheduleSubtotalCents(draft.items), 150000);
  // Decimals multiply exactly in minor units: 2.5 × 100.00 = 250.00.
  assert.equal(scheduleSubtotalCents([{ description: "Hours", quantity: 2.5, unitPriceCents: 10000 }]), 25000);
});

test("the one-line summary reads like a sentence", () => {
  assert.equal(
    scheduleSummary(schedule({ nextRunDate: "2026-12-02", occurrences: 3 })),
    "Every month · next 2026-12-02 · 3 sent",
  );
  assert.equal(
    scheduleSummary(schedule({ status: "paused" })),
    "Every month · paused",
  );
  assert.equal(
    scheduleSummary(schedule({ status: "finished", maxOccurrences: 12, occurrences: 12 })),
    "Every month · finished · 12 sent · limit 12",
  );
});
