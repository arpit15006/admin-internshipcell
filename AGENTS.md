# AGENTS.md — Admin portal (`admin-internshipcell`)

**Read [`SYSTEM.md`](SYSTEM.md) first.** It describes all four portals, the
shared database, the application lifecycle, deployment and the decision log.
This file adds what is specific to this repo. Where `docs/` or `README.md`
disagree with the code, they are stale: the code wins, then `SYSTEM.md`.

## What this portal owns

* **Accounts:** admin, Internship Cell officers and department coordinators
  (`users`). Students self-register in the Student portal and are never
  created here.
* **Master data:** `departments` (78 administrative), `institutes` (39 → 211
  academic), and the `settings` singleton, which includes the **SMTP config
  used by all four portals**.
* **Oversight:** `securityEvents`, `sessions`, audit and email monitoring,
  analytics and reports.
* **Narrow writes:** `students.institute/department` (origin fix),
  enrollment release, and `advertisements.status` → Closed/Archived.
* Production URL: `https://admin.internship.paruluniversity.ac.in`.

## Layout and commands

```
shared/    @admin/shared — Zod schemas, types, constants
backend/   Express + TS (src/server.ts → app.ts → routes/ → controllers/ → services/ → repositories/mongo/)
frontend/  Next.js 16.2.9 + React 19, React Query, Socket.IO client (hooks/useRealtimeSync.ts)
```

```bash
npm ci                                  # repo root (workspaces)
cd backend  && npm run dev              # :4100
cd frontend && npm run dev              # :3100 (proxies /api → API_ORIGIN, default http://localhost:4100)
cd backend  && npm run build            # → dist/backend/src/server.js
```

## Maintenance scripts (`backend/`)

See `SYSTEM.md` §10 for the full table:

* `seed:mongo`, `seed:master`, `seed:breakglass`
* `seed:wipe-demo` (destructive and guarded)
* `repair:deleted-students`, `cleanup:ad-email`, `normalize`

The root `npm run seed` is **broken** (there is no backend `seed`); don't use
it. `backend/src/createUser.ts` has weak fallbacks; avoid it.

## Key files

| Concern | File |
|---|---|
| Env | `backend/src/config/env.ts` |
| Models (mostly strict) | `backend/src/db/models.ts` |
| Auth, lockout, impersonation, sessions | `backend/src/services/authService.ts`, `middleware/auth.ts` |
| Users and coordinator ↔ department claim | `backend/src/services/userService.ts` |
| Institutes (code and department locking) | `backend/src/services/instituteService.ts`, `frontend/src/components/institutes/` |
| Student origin fix (single-writer exception) | `backend/src/services/studentService.ts` |
| Settings and SMTP | `backend/src/services/settingsService.ts`, `repositories/mongo/systemRepos.ts`, `email/provider.ts` |
| Realtime | `backend/src/realtime/changeStream.ts` |
| Fonts (self-hosted) | `frontend/src/app/layout.tsx`, `frontend/src/app/fonts/` |

## Gotchas

* **PM2 fork × 1, always** (change stream + Socket.IO).
* **Only `role==='admin'` can log in.** Lockout comes from
  `settings.security.accountLockThreshold` (default 5) and **suspends** the
  account; there is no timed unlock.
* **One department = one coordinator.** Creating, updating or deleting a
  coordinator must keep `departments.coordinatorId/coordinatorName` in sync.
* **Deleting a user is a soft delete.** For a student it also releases
  `enrollmentNumber`.
* **There is no "send test email" UI.** The Email card has a known bug:
  saving without retyping the password clears it (`SYSTEM.md` §13 #2).
* **Ad email aliases were removed on purpose** (`SYSTEM.md` §6). Don't add
  alias fields back to institutes or departments.
* `frontend/AGENTS.md` (the Next.js 16 rules) applies to all frontend work.
