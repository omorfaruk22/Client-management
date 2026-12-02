import { CheckCircle2, Database, KeyRound, UserRound } from "lucide-react";
import {
  changePasswordAction,
  updateProfileAction,
} from "@/app/actions/settings";
import { SubmitButton } from "@/components/forms";
import { SecurityPanel } from "@/components/SecurityPanel";
import { PageHeader, SectionCard } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getStore } from "@/lib/store";
import { CURRENCIES, formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

const MESSAGES: Record<string, string> = {
  name: "Please enter your full name.",
  email: "That email address doesn't look right.",
  taken: "Another account already uses that email.",
  "current-password": "Your current password is incorrect.",
  "password-length": "New password must be at least 8 characters.",
};

const SAVED: Record<string, string> = {
  profile: "Profile updated.",
  password: "Password changed.",
};

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const store = await getStore();

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Settings"
        subtitle="Your profile, security and workspace preferences."
      />

      {params.saved && SAVED[params.saved] ? (
        <p className="mb-4 flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700 ring-1 ring-emerald-100 ring-inset">
          <CheckCircle2 className="h-4 w-4" /> {SAVED[params.saved]}
        </p>
      ) : null}
      {params.error && MESSAGES[params.error] ? (
        <p className="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-100 ring-inset">
          {MESSAGES[params.error]}
        </p>
      ) : null}

      <div className="space-y-4">
        <SectionCard title="Profile">
          <form action={updateProfileAction} className="space-y-4 p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="name">
                  Full name
                </label>
                <input
                  id="name"
                  name="name"
                  required
                  defaultValue={user.name}
                  className="input"
                />
              </div>
              <div>
                <label className="label" htmlFor="email">
                  Email
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  defaultValue={user.email}
                  className="input"
                />
              </div>
              <div>
                <label className="label" htmlFor="company">
                  Company / studio
                </label>
                <input
                  id="company"
                  name="company"
                  defaultValue={user.company ?? ""}
                  className="input"
                  placeholder="Northstar Studio"
                />
              </div>
              <div>
                <label className="label" htmlFor="currency">
                  Currency
                </label>
                <select
                  id="currency"
                  name="currency"
                  defaultValue={user.currency}
                  className="input"
                >
                  {CURRENCIES.map((currency) => (
                    <option key={currency.code} value={currency.code}>
                      {currency.symbol} {currency.code} — {currency.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end">
              <SubmitButton>Save profile</SubmitButton>
            </div>
          </form>
        </SectionCard>

        <SecurityPanel twoFactorEnabled={user.twoFactorEnabled} />

        <SectionCard
          title="Password"
          description="Use at least 8 characters. You'll stay signed in on this device."
        >
          <form action={changePasswordAction} className="space-y-4 p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="current">
                  Current password
                </label>
                <input
                  id="current"
                  name="current"
                  type="password"
                  required
                  autoComplete="current-password"
                  className="input"
                />
              </div>
              <div>
                <label className="label" htmlFor="next">
                  New password
                </label>
                <input
                  id="next"
                  name="next"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  className="input"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <SubmitButton className="btn-secondary" pendingText="Updating…">
                <KeyRound className="h-4 w-4" /> Change password
              </SubmitButton>
            </div>
          </form>
        </SectionCard>

        <SectionCard title="Workspace">
          <div className="divide-y divide-slate-100">
            {[
              {
                icon: UserRound,
                label: "Signed in as",
                value: `${user.name} · ${user.email}`,
              },
              {
                icon: Database,
                label: "Data store",
                value:
                  store.driver === "mongodb"
                    ? "MongoDB Atlas"
                    : "Local SQLite file (set MONGODB_URI for Atlas)",
              },
              {
                icon: CheckCircle2,
                label: "Member since",
                value: formatDate(user.createdAt),
              },
            ].map((row) => (
              <div key={row.label} className="flex items-center gap-3 px-5 py-3.5">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                  <row.icon className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                    {row.label}
                  </p>
                  <p className="text-sm text-slate-700">{row.value}</p>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
