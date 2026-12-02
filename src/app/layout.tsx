import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ClientDesk — Client management",
  description:
    "A calm place to manage clients, projects, tasks and invoices in one workspace.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
