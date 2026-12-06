"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  Banknote,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  CalendarDays,
  CheckSquare,
  FileSignature,
  FileText,
  FolderKanban,
  FolderOpen,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Megaphone,
  Menu,
  MessagesSquare,
  Package,
  Plug,
  Plus,
  Repeat,
  ScrollText,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Timer,
  TrendingUp,
  UserCog,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { cn, initials } from "@/lib/utils";
import { LiveNotificationBadge } from "@/components/NotificationStream";
import { can } from "@/lib/permissions";
import type { UserWithRole } from "@/lib/types";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/clients", label: "Clients", icon: Users, permission: "clients.read" },
  { href: "/leads", label: "Leads", icon: TrendingUp, permission: "leads.read" },
  { href: "/deals", label: "Deals", icon: Sparkles, permission: "deals.read" },
  { href: "/quotations", label: "Quotations", icon: FileSignature, permission: "quotations.read" },
  { href: "/projects", label: "Projects", icon: FolderKanban, permission: "projects.read" },
  { href: "/tasks", label: "Tasks", icon: CheckSquare, permission: "tasks.read" },
  { href: "/time", label: "Time tracking", icon: Timer, permission: "time.read" },
  { href: "/invoices", label: "Invoices", icon: FileText, permission: "invoices.read" },
  {
    href: "/invoices/recurring",
    label: "Recurring",
    icon: Repeat,
    permission: "invoices.read",
  },
  { href: "/payments", label: "Payments", icon: Banknote, permission: "payments.read" },
  { href: "/expenses", label: "Expenses", icon: Wallet, permission: "expenses.read" },
  { href: "/support", label: "Support", icon: LifeBuoy, permission: "support.read" },
  { href: "/products", label: "Products", icon: Package, permission: "products.read" },
  { href: "/communications", label: "Communications", icon: MessagesSquare, permission: "communications.read" },
  { href: "/campaigns", label: "Campaigns", icon: Megaphone, permission: "campaigns.read" },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/knowledge", label: "Knowledge base", icon: BookOpen, permission: "kb.read" },
  { href: "/documents", label: "Documents", icon: FolderOpen, permission: "documents.read" },
  { href: "/automation", label: "Automation", icon: Bot, permission: "automation.read" },
  { href: "/integrations", label: "Integrations", icon: Plug, permission: "integrations.read" },
];

const ORG_NAV = [
  { href: "/reports", label: "Reports", icon: BarChart3, permission: "reports.read" },
  { href: "/team", label: "Team", icon: UserCog, permission: "users.read" },
  { href: "/roles", label: "Roles", icon: ShieldCheck, permission: "roles.read" },
  { href: "/audit-logs", label: "Audit log", icon: ScrollText, permission: "audit.read" },
  {
    href: "/custom-fields",
    label: "Custom fields",
    icon: SlidersHorizontal,
    permission: "custom.read",
  },
];

export function AppShell({
  user,
  notificationCount = 0,
  children,
}: {
  user: UserWithRole;
  notificationCount?: number;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  const nav = (
    <>
      <div className="flex items-center gap-2.5 px-5 py-5">
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-sm font-bold text-white shadow-sm">
          CD
        </span>
        <div className="leading-tight">
          <p className="text-sm font-semibold text-slate-900">ClientDesk</p>
          <p className="text-[11px] text-slate-500">Client management</p>
        </div>
      </div>

      <form action="/search" className="mb-2 px-3">
        <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-2.5 py-1.5 text-sm text-slate-500 focus-within:border-brand-300 focus-within:bg-white">
          <Search className="h-3.5 w-3.5" />
          <input
            name="q"
            placeholder="Search everything…"
            className="w-full bg-transparent text-[13px] text-slate-700 outline-none placeholder:text-slate-400"
          />
        </label>
      </form>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3">
        <p className="px-3 pt-2 pb-1 text-[10px] font-semibold tracking-widest text-slate-400 uppercase">
          Workspace
        </p>
        {NAV.filter((item) => !item.permission || can(user.permissions, item.permission)).map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              /* Every route here is dynamic and the store answers in ~190 ms,
                 so letting Next prefetch a boundary for all ~25 links at once
                 would fire 25 lambda invocations on every page load. The
                 loading.tsx boundary renders on click instead. */
              prefetch={false}
              className={cn(
                "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                active
                  ? "bg-brand-50 text-brand-700"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900",
              )}
            >
              {active ? (
                <span className="absolute top-1/2 left-0 h-5 w-1 -translate-y-1/2 rounded-r-full bg-brand-500" />
              ) : null}
              <Icon
                className={cn(
                  "h-[18px] w-[18px]",
                  active
                    ? "text-brand-600"
                    : "text-slate-400 group-hover:text-slate-600",
                )}
              />
              {item.label}
            </Link>
          );
        })}
        {ORG_NAV.some((item) => !item.permission || can(user.permissions, item.permission)) ? (
          <p className="px-3 pt-4 pb-1 text-[10px] font-semibold tracking-widest text-slate-400 uppercase">
            Organisation
          </p>
        ) : null}
        {ORG_NAV.filter((item) => !item.permission || can(user.permissions, item.permission)).map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              /* Every route here is dynamic and the store answers in ~190 ms,
                 so letting Next prefetch a boundary for all ~25 links at once
                 would fire 25 lambda invocations on every page load. The
                 loading.tsx boundary renders on click instead. */
              prefetch={false}
              className={cn(
                "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                active
                  ? "bg-brand-50 text-brand-700"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900",
              )}
            >
              {active ? (
                <span className="absolute top-1/2 left-0 h-5 w-1 -translate-y-1/2 rounded-r-full bg-brand-500" />
              ) : null}
              <Icon
                className={cn(
                  "h-[18px] w-[18px]",
                  active ? "text-brand-600" : "text-slate-400 group-hover:text-slate-600",
                )}
              />
              {item.label}
            </Link>
          );
        })}
        <p className="px-3 pt-4 pb-1 text-[10px] font-semibold tracking-widest text-slate-400 uppercase">
          Account
        </p>
        <Link
          href="/settings"
          className={cn(
            "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
            isActive("/settings")
              ? "bg-brand-50 text-brand-700"
              : "text-slate-600 hover:bg-slate-50 hover:text-slate-900",
          )}
        >
          <Settings
            className={cn(
              "h-[18px] w-[18px]",
              isActive("/settings")
                ? "text-brand-600"
                : "text-slate-400 group-hover:text-slate-600",
            )}
          />
          Settings
        </Link>
      </nav>

      <div className="mx-3 mb-3 rounded-xl bg-gradient-to-br from-slate-900 to-slate-800 p-3.5 text-white">
        <p className="flex items-center gap-1.5 text-xs font-semibold">
          <Sparkles className="h-3.5 w-3.5 text-amber-300" />
          Quick actions
        </p>
        <div className="mt-2 grid gap-1.5">
          <Link
            href="/clients/new"
            className="flex items-center gap-2 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs text-white/90 transition hover:bg-white/20"
          >
            <Plus className="h-3.5 w-3.5" /> New client
          </Link>
          <Link
            href="/invoices/new"
            className="flex items-center gap-2 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs text-white/90 transition hover:bg-white/20"
          >
            <FileText className="h-3.5 w-3.5" /> New invoice
          </Link>
        </div>
      </div>

      <div className="border-t border-slate-100 p-3">
        <div className="flex items-center gap-2.5 rounded-xl px-2 py-1.5">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700">
            {initials(user.name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-800">
              {user.name}
            </p>
            <p className="truncate text-[11px] text-slate-500">{user.roleName}</p>
          </div>
          <a
            href="/logout"
            title="Sign out"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <LogOut className="h-4 w-4" />
          </a>
        </div>
      </div>
    </>
  );

  return (
    <div className="min-h-screen">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[260px] flex-col border-r border-slate-200 bg-white lg:flex">
        {nav}
      </aside>

      {/* Mobile sidebar */}
      {open ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            onClick={() => setOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 flex w-[270px] flex-col bg-white shadow-2xl">
            <button
              onClick={() => setOpen(false)}
              className="absolute top-4 right-3 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              aria-label="Close menu"
            >
              <X className="h-4 w-4" />
            </button>
            {nav}
          </aside>
        </div>
      ) : null}

      <div className="lg:pl-[260px]">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/80 px-4 backdrop-blur-md lg:hidden">
          <button
            onClick={() => setOpen(true)}
            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-semibold text-slate-900">ClientDesk</span>
          <Link
            href="/notifications"
            className="relative ml-auto rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
            aria-label="Notifications"
          >
            <Bell className="h-5 w-5" />
            <LiveNotificationBadge
              initial={notificationCount}
              className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white"
            />
          </Link>
        </header>

        <div className="hidden justify-end px-8 pt-4 lg:flex">
          <Link
            href="/notifications"
            className="relative inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 shadow-sm hover:border-brand-300 hover:text-brand-700"
          >
            <Bell className="h-4 w-4" />
            Notifications
            <LiveNotificationBadge
              initial={notificationCount}
              className="flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white"
            />
          </Link>
        </div>

        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
