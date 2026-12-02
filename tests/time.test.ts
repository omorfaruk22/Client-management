import assert from "node:assert/strict";
import test from "node:test";
import {
  billableAmountCents,
  formatDuration,
  hoursLabel,
  parseDurationInput,
  secondsBetween,
  timeTotals,
  weekRange,
} from "../src/lib/time";

test("elapsed seconds are floored and never negative", () => {
  const start = "2026-12-02T09:00:00.000Z";
  assert.equal(secondsBetween(start, "2026-12-02T10:30:15.500Z"), 5415);
  assert.equal(secondsBetween(start, "2026-12-02T09:00:00.000Z"), 0);
  // Clock skew / bad input must not produce negative time.
  assert.equal(secondsBetween(start, "2026-12-02T08:00:00.000Z"), 0);
  assert.equal(secondsBetween("not-a-date", start), 0);
});

test("durations render as h/m/s without decimals", () => {
  assert.equal(formatDuration(0), "0s");
  assert.equal(formatDuration(45), "45s");
  assert.equal(formatDuration(60), "1m");
  assert.equal(formatDuration(90 * 60), "1h 30m");
  assert.equal(formatDuration(2 * 3600 + 5), "2h 00m");
  assert.equal(hoursLabel(90 * 60), "1.50");
});

test("billable amounts stay in integer minor units", () => {
  // 1h 30m at 1,000.00 BDT/hour → 1,500.00 BDT
  assert.equal(billableAmountCents(5400, 100_000), 150_000);
  // 20 minutes at 450.50 BDT/hour → 150.1666… → 150.17 BDT = 15017 cents
  assert.equal(billableAmountCents(1200, 45_050), 15_017);
  // Guards against negative or fractional input.
  assert.equal(billableAmountCents(-60, 100_000), 0);
  assert.equal(billableAmountCents(3600, -5), 0);
  // Each 5-minute slice rounds to the nearest paisa, so summing 12 of them lands
  // within a rounding unit (never a drifting float) of the exact 1,000.00.
  const slices = Array.from({ length: 12 }, () => billableAmountCents(300, 100_000));
  const exactPerSlice = (300 * 100_000) / 3600;
  for (const slice of slices) {
    assert.ok(Math.abs(slice - exactPerSlice) <= 0.5, `${slice} is off by more than half a paisa`);
    assert.equal(Number.isInteger(slice), true);
  }
  const total = slices.reduce((sum, value) => sum + value, 0);
  assert.ok(Math.abs(total - 100_000) <= slices.length, `${total} drifted too far`);
});

test("manual duration input validates and converts", () => {
  assert.equal(parseDurationInput(1, 30), 5400);
  assert.equal(parseDurationInput("2", "5"), 7500);
  assert.equal(parseDurationInput(0, 0), null);
  assert.equal(parseDurationInput(0, 60), null);
  assert.equal(parseDurationInput(-1, 10), null);
  assert.equal(parseDurationInput("abc", 10), null);
  assert.equal(parseDurationInput(25 * 24, 0), 25 * 24 * 3600);
});

test("the week runs Monday to Monday in UTC", () => {
  // 2026-12-02 is a Wednesday
  const { start, end } = weekRange(new Date("2026-12-02T15:00:00.000Z"));
  assert.equal(start, "2026-11-30T00:00:00.000Z");
  assert.equal(end, "2026-12-07T00:00:00.000Z");

  // Sunday belongs to the week that started six days earlier
  const sunday = weekRange(new Date("2026-12-06T23:00:00.000Z"));
  assert.equal(sunday.start, "2026-11-30T00:00:00.000Z");
});

test("totals split billable from non-billable and group by project", () => {
  const totals = timeTotals([
    { durationSeconds: 3600, billable: true, amountCents: 100_000, projectId: "p1" },
    { durationSeconds: 1800, billable: false, amountCents: 0, projectId: "p1" },
    { durationSeconds: 900, billable: true, amountCents: 25_000, projectId: "p2" },
    { durationSeconds: 0, billable: true, amountCents: 0, projectId: null },
  ]);

  assert.equal(totals.totalSeconds, 6300);
  assert.equal(totals.billableSeconds, 4500);
  assert.equal(totals.billableCents, 125_000);
  assert.deepEqual(totals.byProject.get("p1"), { seconds: 5400, cents: 100_000 });
  assert.deepEqual(totals.byProject.get("p2"), { seconds: 900, cents: 25_000 });
  assert.deepEqual(totals.byProject.get("none"), { seconds: 0, cents: 0 });
});
