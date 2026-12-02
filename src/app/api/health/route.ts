import { NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import * as storeModule from "@/lib/store";

export const dynamic = "force-dynamic";

/** Lightweight readiness probe: which storage driver is live right now. */
export async function GET() {
  try {
    const store = await getStore();
    const users = await store.all("users");
    return NextResponse.json({
      ok: true,
      driver: store.driver,
      mongoConfigured: Boolean(process.env.MONGODB_URI),
      mongoError: (storeModule as { lastMongoError?: string | null }).lastMongoError ?? null,
      users: users.length,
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
