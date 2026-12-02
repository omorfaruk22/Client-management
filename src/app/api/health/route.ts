import { NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import * as storeModule from "@/lib/store";
import { storageStatus } from "@/lib/storage";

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

/** Lightweight readiness probe: which storage driver is live right now. */
export async function GET(request: Request) {
  const wantDeps = new URL(request.url).searchParams.get("deps") === "1";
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
      channels: {
        email: Boolean(process.env.RESEND_API_KEY),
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
