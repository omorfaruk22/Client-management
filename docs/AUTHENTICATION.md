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

## Not implemented yet

Refresh-token rotation, 2FA/TOTP and password-reset email. The session model is a
single stateless JWT, so adding rotation means adding a `sessions` collection and a
`jti` claim; that is deliberately deferred rather than faked.
