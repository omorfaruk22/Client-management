import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["*.e2b.app", "*.arena.ai"],
  serverExternalPackages: ["better-sqlite3", "exceljs", "pdf-lib", "nodemailer"],
  eslint: { ignoreDuringBuilds: true },
};

export default nextConfig;
