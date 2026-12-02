import { NextResponse } from "next/server";
import { clearRefreshCookie, clearSessionCookie, readRefreshCookie } from "@/lib/auth";
import { revokeRefreshToken } from "@/lib/refresh";

export async function GET(request: Request) {
  // Kill the refresh-token family first so a copied token dies with the session.
  const refreshToken = await readRefreshCookie();
  if (refreshToken) await revokeRefreshToken(refreshToken, "logout");
  await clearRefreshCookie();
  await clearSessionCookie();
  return NextResponse.redirect(new URL("/login", request.url));
}
