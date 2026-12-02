"use client";

import { useActionState } from "react";
import { KeyRound, ShieldCheck } from "lucide-react";
import { cancelTwoFactorAction, verifyTwoFactorAction, type AuthState } from "@/app/actions/auth";
import { SubmitButton } from "@/components/forms";

export function TwoFactorForm({ email }: { email: string }) {
  const [state, formAction] = useActionState<AuthState, FormData>(verifyTwoFactorAction, null);

  return (
    <div>
      <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-[11px] font-semibold text-brand-700 ring-1 ring-brand-200 ring-inset">
        <ShieldCheck className="h-3.5 w-3.5" /> Two-factor step
      </span>
      <h2 className="mt-4 text-2xl font-semibold tracking-tight text-slate-900">Enter your code</h2>
      <p className="mt-1.5 text-sm text-slate-500">
        Password accepted for <span className="font-medium text-slate-700">{email}</span>. Open your authenticator
        app and type the current 6-digit code — or use one of your recovery codes.
      </p>

      <form action={formAction} className="mt-7 space-y-4">
        {state?.error ? (
          <p className="rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-700 ring-1 ring-rose-100 ring-inset">
            {state.error}
          </p>
        ) : null}

        <div>
          <label className="label" htmlFor="code">Verification code</label>
          <div className="relative">
            <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              required
              placeholder="123 456"
              className="input pl-9 tracking-[0.3em]"
            />
          </div>
        </div>

        <SubmitButton className="btn-primary w-full justify-center">Verify and sign in</SubmitButton>
      </form>

      <form action={cancelTwoFactorAction} className="mt-3">
        <button type="submit" className="text-xs font-medium text-slate-500 hover:text-slate-800">
          Cancel and start over
        </button>
      </form>
    </div>
  );
}
