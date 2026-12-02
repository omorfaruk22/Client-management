/** Money helpers — every amount in this app is an integer number of minor units. */

export type MoneyLine = { quantity: number; unitPriceCents: number };

export function lineTotalCents(item: MoneyLine): number {
  return Math.round(item.quantity * item.unitPriceCents);
}

export function invoiceTotals(items: MoneyLine[], taxRate: number) {
  const subtotalCents = items.reduce((sum, item) => sum + lineTotalCents(item), 0);
  const taxCents = Math.round((subtotalCents * (taxRate ?? 0)) / 100);
  return { subtotalCents, taxCents, totalCents: subtotalCents + taxCents };
}

/** Net received = payments − refunds. Never stored, always derived. */
export function netPaidCents(
  payments: Array<{ amountCents: number; kind?: string }>,
): number {
  return payments.reduce(
    (sum, payment) => sum + (payment.kind === "refund" ? -payment.amountCents : payment.amountCents),
    0,
  );
}
