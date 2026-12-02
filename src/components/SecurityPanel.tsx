"use client";

import { useActionState, useState } from "react";
import { Check, Copy, KeyRound, ShieldCheck, ShieldOff } from "lucide-react";
import { changePasswordAction, type SecurityState } from "@/app/actions/auth";
import {
  disableTwoFactorAction,
  enableTwoFactorAction,
  regenerateBackupCodesAction,
  startTwoFactorAction,
  type SetupState,
} from "@/app/actions/security";
import { SubmitButton } from "@/components/forms";

function Notice({ state }: { state: { error?: string; success?: string } | null }) {
  if (!state?.error && !state?.success) return null;
  return (
    <p
      className={
        state.error
          ? "rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 ring-1 ring-rose-100 ring-inset"
          : "rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-700 ring-1 ring-emerald-100 ring-inset"
      }
    >
      {state.error ?? state.success}
    </p>
  );
}

function CodeList({ codes }: { codes: string[] }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-xl bg-slate-900 p-4 text-white">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-white/90">Save these recovery codes now</p>
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard?.writeText(codes.join("\n"));
            setCopied(true);
          }}
          className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-1 text-[11px] font-medium hover:bg-white/20"
        >
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />} {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-1.5 font-mono text-[12px] tracking-wider">
        {codes.map((code) => (
          <span key={code} className="rounded bg-white/5 px-2 py-1">{code}</span>
        ))}
      </div>
      <p className="mt-3 text-[11px] leading-relaxed text-white/60">
        Each code works once, and only in place of the app code. They are stored hashed — we cannot show them again.
      </p>
    </div>
  );
}

export function SecurityPanel({
  twoFactorEnabled,
  showPassword = false,
}: {
  twoFactorEnabled: boolean;
  /** Settings already renders its own password card, so this is opt-in. */
  showPassword?: boolean;
}) {
  const [passwordState, passwordAction] = useActionState<SecurityState, FormData>(changePasswordAction, null);
  const [setup, startSetup] = useActionState<SetupState, FormData>(startTwoFactorAction, null);
  const [confirmState, confirmAction] = useActionState<SetupState, FormData>(enableTwoFactorAction, null);
  const [disableState, disableAction] = useActionState<SetupState, FormData>(disableTwoFactorAction, null);
  const [codesState, codesAction] = useActionState<SetupState, FormData>(regenerateBackupCodesAction, null);

  const enabled = twoFactorEnabled || Boolean(confirmState?.codes);
  const secret = confirmState?.secret ?? setup?.secret;
  const uri = confirmState?.uri ?? setup?.uri;

  return (
    <div className="space-y-4">
      {showPassword ? (
      <section className="card p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <KeyRound className="h-4 w-4 text-brand-600" /> Password
        </h2>
        <p className="mt-1 text-xs text-slate-500">Changing it signs nobody out — existing sessions keep working.</p>
        <form action={passwordAction} className="mt-4 grid gap-3 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor="currentPassword">Current</label>
            <input id="currentPassword" name="currentPassword" type="password" required autoComplete="current-password" className="input" />
          </div>
          <div>
            <label className="label" htmlFor="newPassword">New</label>
            <input id="newPassword" name="newPassword" type="password" required minLength={8} autoComplete="new-password" className="input" />
          </div>
          <div>
            <label className="label" htmlFor="confirmPassword">Repeat new</label>
            <input id="confirmPassword" name="confirmPassword" type="password" required minLength={8} autoComplete="new-password" className="input" />
          </div>
          <div className="sm:col-span-3">
            <Notice state={passwordState} />
          </div>
          <div className="sm:col-span-3">
            <SubmitButton className="btn-primary">Update password</SubmitButton>
          </div>
        </form>
      </section>
      ) : null}

      <section className="card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <ShieldCheck className="h-4 w-4 text-brand-600" /> Two-factor authentication
            </h2>
            <p className="mt-1 max-w-xl text-xs text-slate-500">
              Time-based one-time codes (RFC 6238) from any authenticator app — Google Authenticator, 1Password,
              Authy. The secret stays on the server, hashed recovery codes let you back in if the phone is lost.
            </p>
          </div>
          <span
            className={
              enabled
                ? "rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200 ring-inset"
                : "rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200 ring-inset"
            }
          >
            {enabled ? "On" : "Off"}
          </span>
        </div>

        {!enabled ? (
          <div className="mt-4 space-y-3">
            <form action={startSetup}>
              <button type="submit" className="btn-secondary">Set up authenticator</button>
            </form>
            <Notice state={setup} />

            {secret && uri ? (
              <div className="rounded-xl border border-slate-200 p-4">
                <p className="text-xs text-slate-500">
                  Add this key to your app (or paste the URI), then confirm with the current code.
                </p>
                <p className="mt-2 font-mono text-[13px] break-all rounded-lg bg-slate-50 px-2 py-1.5 text-slate-800">
                  {secret}
                </p>
                <p className="mt-2 font-mono text-[10px] break-all text-slate-400">{uri}</p>
                <form action={confirmAction} className="mt-3 flex flex-wrap items-end gap-2">
                  <input type="hidden" name="secret" value={secret} />
                  <div>
                    <label className="label" htmlFor="code">Code from the app</label>
                    <input id="code" name="code" inputMode="numeric" required placeholder="123456" className="input w-40 tracking-[0.2em]" />
                  </div>
                  <SubmitButton>Turn on 2FA</SubmitButton>
                </form>
                <Notice state={confirmState} />
              </div>
            ) : null}

            {confirmState?.codes ? <CodeList codes={confirmState.codes} /> : null}
          </div>
        ) : (
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-semibold text-slate-700">Turn it off</p>
              <p className="mt-1 text-[11px] text-slate-500">Requires your password. Recovery codes are deleted.</p>
              <form action={disableAction} className="mt-3 space-y-2">
                <input
                  name="password"
                  type="password"
                  required
                  autoComplete="current-password"
                  placeholder="Current password"
                  className="input"
                />
                <SubmitButton className="btn-secondary"><ShieldOff className="h-4 w-4" /> Disable 2FA</SubmitButton>
                <Notice state={disableState} />
              </form>
            </div>

            <div className="rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-semibold text-slate-700">New recovery codes</p>
              <p className="mt-1 text-[11px] text-slate-500">Needs a current code. Old codes stop working.</p>
              <form action={codesAction} className="mt-3 space-y-2">
                <input
                  name="code"
                  inputMode="numeric"
                  required
                  placeholder="123456"
                  className="input tracking-[0.2em]"
                />
                <SubmitButton className="btn-secondary">Regenerate codes</SubmitButton>
                <Notice state={codesState} />
              </form>
            </div>
          </div>
        )}
      </section>

      {codesState?.codes ? <CodeList codes={codesState.codes} /> : null}
    </div>
  );
}
