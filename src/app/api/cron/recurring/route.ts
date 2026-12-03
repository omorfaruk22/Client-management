import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { listUsers, syncOverdueInvoices } from "@/lib/repo";
import { runRecurringJob } from "@/lib/recurring-runner";

/**
 * The daily scheduler.
 *
 * Vercel Cron calls this with `Authorization: Bearer $CRON_SECRET`; the same
 * endpoint is safe to call from any other scheduler (or `curl` while
 * debugging). It does three things:
 *
 *   1. generates every recurring invoice that is due today (catching up on
 *      missed days, bounded per run),
 *   2. emails those invoices whose schedule asks for it,
 *   3. refreshes overdue notifications + `invoice.overdue` automations.
 *
 * Like the rest of the app, it is idempotent per occurrence: a schedule's
 * `nextRunDate` advances as each invoice is written.
 */

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const authorize = (request: Request) => {
  const expected = process.env.CRON_SECRET ?? "";
  if (!expected) return { ok: false, reason: "CRON_SECRET is not configured" };

  const header = request.headers.get("authorization") ?? "";
  const bearer = header.toLowerCase().startsWith("bearer ") ? header.slice(7) : "";
  const provided = bearer || new URL(request.url).searchParams.get("token") || "";

  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  const match = a.length === b.length && timingSafeEqual(a, b);
  return match ? { ok: true, reason: "" } : { ok: false, reason: "invalid token" };
};

export async function GET(request: Request) {
  const auth = authorize(request);
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.reason }, { status: 401 });
  }

  const today = new Date().toISOString().slice(0, 10);
  try {
    const [recurring, users] = await Promise.all([
      runRecurringJob({ today, actorName: "Scheduler" }),
      listUsers(),
    ]);

    let overdueNotifications = 0;
    for (const user of users) {
      overdueNotifications += await syncOverdueInvoices(user.id);
    }

    return NextResponse.json(
      {
        ok: true,
        today,
        invoicesCreated: recurring.generated.length,
        generated: recurring.generated,
        emails: recurring.emails,
        finished: recurring.finished,
        errors: recurring.errors,
        overdueNotifications,
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        today,
        error: error instanceof Error ? error.message : String(error),
      },
      { status: 500 },
    );
  }
}
