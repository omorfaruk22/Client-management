"use client";

import Link from "next/link";
import { useActionState } from "react";
import { AlertCircle } from "lucide-react";
import { loginAction, registerAction, type AuthState } from "@/app/actions/auth";
import { SubmitButton } from "@/components/forms";

export function LoginForm({ dbWarning = false }: { dbWarning?: boolean }) {
  const [state, formAction] = useActionState<AuthState, FormData>(
    loginAction,
    null,
  );

  return (
    <div>
      <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
        Welcome back
      </h2>
      <p className="mt-1.5 text-sm text-slate-500">
        Sign in to pick up where your studio left off.
      </p>

      {dbWarning ? (
        <p className="mt-5 rounded-xl bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-800 ring-1 ring-amber-200 ring-inset">
          <strong className="font-semibold">Database not connected.</strong>{" "}
          MongoDB Atlas is unreachable, so this deployment is using temporary
          storage. Allow Vercel in Atlas → Network Access (0.0.0.0/0), then
          check <span className="font-mono">/api/health</span>.
        </p>
      ) : null}

      <form action={formAction} className="mt-7 space-y-4">
        {state?.error ? (
          <p className="flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-700 ring-1 ring-rose-100 ring-inset">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {state.error}
          </p>
        ) : null}

        <div>
          <label className="label" htmlFor="email">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            defaultValue="demo@clientdesk.app"
            className="input"
            placeholder="you@studio.com"
          />
        </div>

        <div>
          <label className="label" htmlFor="password">
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            defaultValue="demo1234"
            className="input"
            placeholder="••••••••"
          />
        </div>

        <SubmitButton className="btn-primary w-full" pendingText="Signing in…">
          Sign in
        </SubmitButton>
      </form>

      <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-white px-3.5 py-3 text-xs text-slate-500">
        <p className="font-semibold text-slate-700">Demo workspace</p>
        <p className="mt-1">
          <span className="font-mono">demo@clientdesk.app</span> ·{" "}
          <span className="font-mono">demo1234</span> — Super Admin, prefilled
          above with sample clients, leads, deals and invoices.
        </p>
        <p className="mt-2 leading-relaxed">
          Other roles (same password):{" "}
          <span className="font-mono">sales@clientdesk.app</span> (Sales Manager),{" "}
          <span className="font-mono">finance@clientdesk.app</span> (Finance),{" "}
          <span className="font-mono">pm@clientdesk.app</span> (Projects),{" "}
          <span className="font-mono">agent@clientdesk.app</span> (Sales Executive).
        </p>
      </div>

      <p className="mt-6 text-center text-sm text-slate-500">
        New here?{" "}
        <Link href="/register" className="font-semibold text-brand-600 hover:text-brand-700">
          Create an account
        </Link>
      </p>
    </div>
  );
}

export function RegisterForm() {
  const [state, formAction] = useActionState<AuthState, FormData>(
    registerAction,
    null,
  );

  return (
    <div>
      <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
        Create your workspace
      </h2>
      <p className="mt-1.5 text-sm text-slate-500">
        Free to start. Your data stays yours.
      </p>

      <form action={formAction} className="mt-7 space-y-4">
        {state?.error ? (
          <p className="flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-700 ring-1 ring-rose-100 ring-inset">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {state.error}
          </p>
        ) : null}

        <div>
          <label className="label" htmlFor="name">
            Full name
          </label>
          <input id="name" name="name" required className="input" placeholder="Your name" />
        </div>

        <div>
          <label className="label" htmlFor="company">
            Company <span className="font-normal normal-case">(optional)</span>
          </label>
          <input id="company" name="company" className="input" placeholder="Studio or agency name" />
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
            autoComplete="email"
            className="input"
            placeholder="you@studio.com"
          />
        </div>

        <div>
          <label className="label" htmlFor="password">
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            className="input"
            placeholder="At least 8 characters"
          />
        </div>

        <SubmitButton className="btn-primary w-full" pendingText="Creating…">
          Create account
        </SubmitButton>
      </form>

      <p className="mt-6 text-center text-sm text-slate-500">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-brand-600 hover:text-brand-700">
          Sign in
        </Link>
      </p>
    </div>
  );
}
