import Link from "next/link";
import type { ReactNode } from "react";
import { CheckCircle2, FileText, FolderKanban, Users } from "lucide-react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Brand panel */}
      <div className="relative hidden overflow-hidden bg-slate-900 lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="absolute -top-24 -right-24 h-80 w-80 rounded-full bg-brand-600/30 blur-3xl" />
        <div className="absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-emerald-500/20 blur-3xl" />

        <Link href="/" className="relative flex items-center gap-3">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-600 text-sm font-bold text-white">
            CD
          </span>
          <div>
            <p className="text-sm font-semibold text-white">ClientDesk</p>
            <p className="text-[11px] text-white/60">Client management, simplified</p>
          </div>
        </Link>

        <div className="relative max-w-md">
          <h1 className="text-4xl font-semibold tracking-tight text-white">
            Every client, project and invoice in one calm place.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-white/70">
            Stop juggling spreadsheets and chat threads. ClientDesk keeps your
            pipeline, delivery work and money in a single workspace your whole
            studio can trust.
          </p>

          <ul className="mt-8 space-y-3 text-sm text-white/80">
            {[
              { icon: Users, text: "Client directory with contact history and notes" },
              { icon: FolderKanban, text: "Projects with deadlines, budgets and progress" },
              { icon: FileText, text: "Invoices with automatic totals and status tracking" },
              { icon: CheckCircle2, text: "Task list that highlights what needs attention" },
            ].map((item) => (
              <li key={item.text} className="flex items-start gap-3">
                <span className="mt-0.5 inline-flex h-6 w-6 items-center justify-center rounded-lg bg-white/10">
                  <item.icon className="h-3.5 w-3.5" />
                </span>
                {item.text}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative flex items-center gap-6 text-xs text-white/50">
          <span>Built with Next.js</span>
          <span className="h-1 w-1 rounded-full bg-white/30" />
          <span>MongoDB ready</span>
          <span className="h-1 w-1 rounded-full bg-white/30" />
          <span>Deploys on Vercel</span>
        </div>
      </div>

      {/* Form panel */}
      <div className="flex items-center justify-center bg-slate-50 px-5 py-12">
        <div className="w-full max-w-sm">{children}</div>
      </div>
    </div>
  );
}
