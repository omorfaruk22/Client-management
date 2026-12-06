import { NextResponse } from "next/server";
import { getStore, storeCacheStats } from "@/lib/store";
import * as storeModule from "@/lib/store";
import { storageStatus } from "@/lib/storage";
import { emailTransportStatus, probeGmailAuth } from "@/lib/email-transport";
import { timingSafeEqual } from "node:crypto";

export const dynamic = "force-dynamic";

/** Proves the optional document libraries actually load in this runtime. */
async function documentDeps() {
  const result: Record<string, string> = {};
  try {
    const { PDFDocument, StandardFonts } = await import("pdf-lib");
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([200, 120]);
    page.drawText("ok", { x: 10, y: 50, size: 12, font: await pdf.embedFont(StandardFonts.Helvetica) });
    const bytes = await pdf.save();
    result.pdf = `ok:${bytes.byteLength}b`;
  } catch (error) {
    result.pdf = `failed:${error instanceof Error ? error.message : String(error)}`;
  }
  try {
    const ExcelJS = (await import("exceljs")).default;
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet("probe");
    const buffer = await workbook.xlsx.writeBuffer();
    result.xlsx = `ok:${(buffer as ArrayBuffer).byteLength}b`;
  } catch (error) {
    result.xlsx = `failed:${error instanceof Error ? error.message : String(error)}`;
  }
  return result;
}

/**
 * Token-guarded ops probe: checks the Gmail App Password actually authenticates.
 * Guarded so a public health URL cannot be used to hammer Google's SMTP AUTH.
 */
async function emailProbe(token: string) {
  const expected = process.env.HEALTH_PROBE_TOKEN ?? "";
  if (!expected) return { ok: false, error: "HEALTH_PROBE_TOKEN is not set" };
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { ok: false, error: "invalid token" };
  }
  const result = await probeGmailAuth();
  return {
    ok: result.ok,
    provider: emailTransportStatus().provider,
    user: result.user,
    error: result.error,
  };
}

/**
 * Token-guarded store latency probe: how long the page render path actually
 * waits on the document store from *this* region. One row per query the UI does
 * on the dashboard/nav so a slow collection is obvious.
 */
async function storeTimings() {
  const store = await getStore();
  const kinds = ["users", "clients", "projects", "tasks", "invoices", "notifications"] as const;

  const measure = async () => {
    const timings: Record<string, number> = {};
    let total = 0;
    for (const kind of kinds) {
      const started = performance.now();
      const rows = await store.all(kind);
      const elapsed = Math.round(performance.now() - started);
      timings[kind] = elapsed;
      timings[`${kind}Count`] = rows.length;
      total += elapsed;
    }
    return { timings, total };
  };

  // First pass = what a cold navigation pays. Second pass = the same reads
  // again, which the store's read cache should answer without a round trip.
  const first = await measure();
  const second = await measure();

  return {
    timings: first.timings,
    totalMs: first.total,
    repeatTimings: second.timings,
    repeatTotalMs: second.total,
    cache: storeCacheStats(),
    driver: store.driver,
  };
}

/** Lightweight readiness probe: which storage driver is live right now. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const wantDeps = url.searchParams.get("deps") === "1";
  if (url.searchParams.get("probe") === "store") {
    const expected = process.env.HEALTH_PROBE_TOKEN ?? "";
    const provided = url.searchParams.get("token") ?? "";
    const a = Buffer.from(provided);
    const b = Buffer.from(expected);
    const allowed =
      Boolean(expected) && a.length === b.length && timingSafeEqual(a, b);
    if (!allowed) {
      return NextResponse.json({ ok: false, error: "invalid token" }, { status: 401 });
    }
    const result = await storeTimings();
    return NextResponse.json(
      { ok: true, ...result },
      { headers: { "cache-control": "no-store" } },
    );
  }

  if (url.searchParams.get("probe") === "email") {
    // Always 200 with the verdict inside the body: this is a diagnostic, and a
    // failed probe (bad token or rejected App Password) must stay readable.
    const result = await emailProbe(url.searchParams.get("token") ?? "");
    return NextResponse.json(result, { headers: { "cache-control": "no-store" } });
  }
  try {
    const store = await getStore();
    const [users, campaigns, messages] = await Promise.all([
      store.all("users"),
      store.all("campaigns"),
      store.all("messages"),
    ]);
    return NextResponse.json({
      ok: true,
      driver: store.driver,
      mongoConfigured: Boolean(process.env.MONGODB_URI),
      mongoError: (storeModule as { lastMongoError?: string | null }).lastMongoError ?? null,
      users: users.length,
      campaigns: campaigns.length,
      messages: messages.length,
      storage: {
        driver: storageStatus().driver,
        cloudinaryConfigured: storageStatus().cloudinaryConfigured,
        limitBytes: storageStatus().limitBytes,
      },
      email: emailTransportStatus(),
      channels: {
        email: emailTransportStatus().provider !== null,
        sms: Boolean(process.env.SMS_GATEWAY_URL && process.env.SMS_GATEWAY_TOKEN),
        whatsapp: Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID),
      },
      ...(wantDeps ? { deps: await documentDeps() } : {}),
      time: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : "unknown error",
      },
      { status: 503 },
    );
  }
}
