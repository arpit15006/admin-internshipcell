> **Stale reference (written Jul 2026).** Parts of this file no longer match the code. Read `SYSTEM.md` and `AGENTS.md` at the repo root first; where they disagree, the code wins, then `SYSTEM.md`.

# Admin Portal — Security

Mirrors the production standards of the other three portals. Most were already in
place (Admin is a mature backend); the JWT-secret fallback was removed this phase.

## Authentication
- Passwords bcrypt-hashed. **JWT** access (15m) + refresh (7d) in **httpOnly
  cookies** (`admin_access` / `admin_refresh`); `/auth/refresh` rotates.
- **Admin-only login gate:** only `role === 'admin'` may authenticate; a
  non-admin attempt is rejected and logged as a `SUSPICIOUS_ACTIVITY` security
  event. Account lockout after the configured failed-login threshold.
- **Secrets required at startup** — no dev fallback; the server fails fast if
  `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` are missing.

## Authorization
- `requireAuth` + `requireRole('admin')` guard **every** non-auth route
  (enforced centrally in `routes/index.ts`). Authorization is binary
  admin-or-nothing; **impersonation** is the only cross-role capability and is
  restricted to `coordinator` / `internship_cell` targets and fully audited.
- Reads over sibling collections are analytics-only; Admin never mutates workflow
  data (no IDOR into the internship workflow).

## Rate limiting
- Global limiter on `/api`; login additionally rate-limited. `trust proxy` for
  correct client IPs.

## Validation
- Backend-authoritative via `middleware/validate.ts` + `@admin/shared` zod
  schemas; `utils/passwordPolicy.ts` enforces password strength from settings.

## Headers & errors
- **Helmet** applied in `app.ts`. Generic 500s (`middleware/errorHandler.ts`) —
  full error logged to Winston, only a generic message to the client (no
  stack/DB leak). `error` is now returned alongside `message` for cross-portal
  envelope consistency.

## Audit & security telemetry
- All governance actions append to the shared `auditLogs` (`services/auditService.ts`):
  user create/edit/suspend/activate/delete/password-reset/role-change,
  department/cell CRUD, settings update, email resend, report export, session
  revoke, impersonation start/stop, auth login/logout, bulk import/status.
- `securityEvents`: failed logins, account locked, rate-limit hits, password
  resets, role changes, suspensions, suspicious activity — with threshold alerts.

## Known residual risks (accepted / deferred — see MAINTENANCE.md)
1. **Plaintext cell credentials** — `cells.loginId`/`loginPassword` stored
   plaintext (auto-provisioned on cell create). Hash or move to the standard
   bcrypt `users.passwordHash` flow.
2. **Weak generated passwords** — `utils/auth.generatePassword` uses
   `Math.random` (predictable). Use a CSPRNG.
3. **Stateless-JWT revocation** — logout clears cookies; tokens valid until
   expiry (bounded by 15m access TTL); force-logout revokes sessions server-side.
4. **Compatibility alias-union read layer** — unindexed multi-collection scans
   for analytics; simplify once canonical collection names are enforced.
