"use client";

import { useActionState } from "react";
import Link from "next/link";
import { ArrowLeft, Mail, ShieldCheck } from "lucide-react";
import {
  requestPasswordResetAction,
  resetPasswordAction,
  type AuthState,
} from "@/app/actions/auth";
import { SubmitButton } from "@/components/forms";

export function ForgotPasswordForm() {
  const [state, formAction] = useActionState<AuthState, FormData>(requestPasswordResetAction, null);

  return (
    <div>
      <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Forgot your password?</h2>
      <p className="mt-1.5 text-sm text-slate-500">
        Enter the email you sign in with. If the account exists we send a one-time link that expires in an hour.
      </p>

      <form action={formAction} className="mt-7 space-y-4">
        {state?.info ? (
          <p className="rounded-xl bg-emerald-50 px-3 py-2.5 text-sm text-emerald-700 ring-1 ring-emerald-100 ring-inset">
            {state.info}
          </p>
        ) : null}
        {state?.error ? (
          <p className="rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-700 ring-1 ring-rose-100 ring-inset">
            {state.error}
          </p>
        ) : null}
        <div>
          <label className="label" htmlFor="email">Email</label>
          <div className="relative">
            <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input id="email" name="email" type="email" required autoComplete="email" className="input pl-9" placeholder="you@studio.com" />
          </div>
        </div>
        <SubmitButton className="btn-primary w-full justify-center">Send reset link</SubmitButton>
      </form>

      <Link href="/login" className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to sign in
      </Link>
    </div>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, formAction] = useActionState<AuthState, FormData>(resetPasswordAction, null);

  return (
    <div>
      <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-[11px] font-semibold text-brand-700 ring-1 ring-brand-200 ring-inset">
        <ShieldCheck className="h-3.5 w-3.5" /> One-time link
      </span>
      <h2 className="mt-4 text-2xl font-semibold tracking-tight text-slate-900">Choose a new password</h2>
      <p className="mt-1.5 text-sm text-slate-500">At least 8 characters. The link stops working once you save.</p>

      <form action={formAction} className="mt-7 space-y-4">
        <input type="hidden" name="token" value={token} />
        {state?.error ? (
          <p className="rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-700 ring-1 ring-rose-100 ring-inset">
            {state.error}
          </p>
        ) : null}
        <div>
          <label className="label" htmlFor="password">New password</label>
          <input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" className="input" />
        </div>
        <div>
          <label className="label" htmlFor="confirm">Repeat new password</label>
          <input id="confirm" name="confirm" type="password" required minLength={8} autoComplete="new-password" className="input" />
        </div>
        <SubmitButton className="btn-primary w-full justify-center">Save new password</SubmitButton>
      </form>

      <Link href="/login" className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to sign in
      </Link>
    </div>
  );
}
