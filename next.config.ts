import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["*.e2b.app", "*.arena.ai"],
  serverExternalPackages: ["better-sqlite3", "exceljs", "pdf-lib", "nodemailer"],
  eslint: { ignoreDuringBuilds: true },
  experimental: {
    /**
     * Dynamic pages used to be dropped from the client router cache the moment
     * you left them, so every back/forward or revisit re-ran the whole server
     * render. A short window keeps repeat visits instant; server actions still
     * call revalidatePath, so a mutation never leaves stale data on screen.
     */
    staleTimes: { dynamic: 30, static: 300 },
  },
};

export default nextConfig;
