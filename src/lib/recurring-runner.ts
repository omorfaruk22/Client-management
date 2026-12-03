/**
 * The recurring-invoice job: what the daily cron (and the "Run now" button)
 * actually calls.
 *
 * It lives outside `repo.ts` on purpose — the store layer stays free of the
 * outbox, and the email step can be skipped in tests by calling the repo runner
 * directly.
 */

import { runRecurringSchedules, type RecurringRunResult } from "./repo";
import { sendInvoiceMail } from "./invoice-mail";

export type RecurringJobResult = RecurringRunResult & {
  emails: Array<{
    invoiceId: string;
    number: string;
    status: string;
    to: string;
    error: string | null;
  }>;
};

/** Generates due invoices, then emails the ones whose schedule asked for it. */
export async function runRecurringJob(options: {
  today?: string;
  scheduleId?: string;
  actorId?: string;
  actorName?: string;
  currency?: string;
} = {}): Promise<RecurringJobResult> {
  const result = await runRecurringSchedules({
    today: options.today,
    scheduleId: options.scheduleId,
    actorId: options.actorId,
    actorName: options.actorName,
  });

  const emails: RecurringJobResult["emails"] = [];
  for (const run of result.generated) {
    if (!run.emailClient) continue;
    const sent = await sendInvoiceMail({
      userId: run.userId,
      invoiceId: run.invoiceId,
      currency: options.currency,
    }).catch((error) => ({
      status: "failed" as const,
      messageId: "",
      to: "",
      error: error instanceof Error ? error.message : String(error),
    }));
    emails.push({
      invoiceId: run.invoiceId,
      number: run.number,
      status: sent.status,
      to: sent.to,
      error: sent.error,
    });
  }

  return { ...result, emails };
}
