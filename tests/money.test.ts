import assert from "node:assert/strict";
import test from "node:test";
import { invoiceTotals, netPaidCents } from "../src/lib/money";
import { toCents } from "../src/lib/utils";

test("toCents parses mixed input into integer minor units", () => {
  assert.equal(toCents("250000"), 25_000_000);
  assert.equal(toCents("250000.5"), 25_000_050);
  assert.equal(toCents("৳ 1,250.75"), 125_075);
  assert.equal(toCents(""), 0);
  assert.equal(toCents("not a number"), 0);
});

test("invoiceTotals multiplies, rounds once and adds tax", () => {
  const totals = invoiceTotals(
    [
      { quantity: 2, unitPriceCents: 125_050 },
      { quantity: 3, unitPriceCents: 33_333 },
    ],
    5,
  );
  assert.equal(totals.subtotalCents, 350_099);
  assert.equal(totals.taxCents, 17_505);
  assert.equal(totals.totalCents, 367_604);
});

test("invoiceTotals with zero rate keeps the subtotal", () => {
  const totals = invoiceTotals([{ quantity: 1, unitPriceCents: 1 }], 0);
  assert.deepEqual(totals, { subtotalCents: 1, taxCents: 0, totalCents: 1 });
});

test("netPaidCents subtracts refunds from payments", () => {
  assert.equal(
    netPaidCents([{ amountCents: 500_00 }, { amountCents: 200_00 }, { amountCents: 100_00, kind: "refund" }]),
    600_00,
  );
  assert.equal(netPaidCents([]), 0);
});
