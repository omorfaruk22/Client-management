# Authentication

- Passwords hashed with **bcrypt** (`bcryptjs`, cost 10).
- Session = signed **JWT (HS256)**, `sub = userId`, 30-day expiry, stored in the
  `cms_session` cookie: `HttpOnly`, `SameSite=Lax`, `Secure` in production.
- Secret from `AUTH_SECRET` (32+ random bytes). Rotating it signs everyone out.
- `getCurrentUser()` (React `cache`) reads the cookie, verifies the JWT, loads the
  user **and their role permissions**, and rejects deactivated accounts.
- `requireUser()` redirects to `/login`; `requirePermission(perm)` redirects to
  `/?denied=1`.
- Every server action re-checks the permission — a crafted POST cannot bypass the UI.
- Failed logins return a generic error; the audit log records successful sign-ins.

## Registration

The first account created owns the workspace (`super_admin`); later self-service
sign-ups receive the `employee` role and must be promoted by an admin.

## Two-factor authentication (TOTP)

Implemented in `src/lib/totp.ts` on top of `node:crypto` — no third-party service.

- Setup lives in **Settings → Two-factor authentication**. The browser asks the server
  for a fresh 160-bit secret (base32) plus an `otpauth://` URI, then confirms with the
  current 6-digit code before anything is switched on.
- Codes: SHA-1, 6 digits, 30-second step, ±1 step of drift tolerated.
- On enable we generate **8 recovery codes** (`XXXXX-XXXXX`), show them once and store
  only bcrypt hashes. Each code works a single time and is deleted when used.
- The secret never leaves the server: `safeUser()` strips `passwordHash`,
  `twoFactorSecret` and the recovery hashes before a user object reaches a page.
- Sign-in with 2FA on: password step sets a 10-minute `cms_2fa_pending` JWT cookie and
  redirects to `/login/2fa`. Only a valid TOTP or recovery code issues the real session.
- Turning 2FA off requires the account password; regenerating codes requires a TOTP.
- Both changes and recovery-code usage are written to the audit log.

## Password changes and resets

- **Change** (signed in): Settings → Password, current password required.
- **Reset** (signed out): `/forgot-password` issues a 32-byte token stored as a SHA-256
  hash with a 60-minute TTL; `/login/reset/<token>` sets the new password and burns the
  token. Responses never reveal whether an account exists.
- The reset link is delivered by the email outbox (`RESEND_API_KEY`); without a key the
  message stays queued and is visible under `/integrations`, and an admin with
  `users.manage` can also issue a link from the Team page.

## Not implemented yet

Refresh-token rotation. The session model is a single stateless JWT, so rotation means
adding a `sessions` collection plus a `jti` claim — deliberately deferred rather than
faked.
