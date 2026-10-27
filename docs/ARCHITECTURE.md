> **Stale reference (written Jul 2026).** Parts of this file no longer match the code. Read `SYSTEM.md` and `AGENTS.md` at the repo root first; where they disagree, the code wins, then `SYSTEM.md`.

# Admin Portal — Architecture & Overview

The Admin (Super Admin / System Administration) Portal is one of **four
independent applications** (Student, Coordinator, TEC Cell, Admin) sharing **one
MongoDB database** (`parul_internship_system`). Admin owns **system
administration** — it never participates in the internship workflow.

- **Frontend:** Next.js (App Router) + TypeScript. Port 3100; rewrites `/api/*`
  to the Express backend (**same-origin**, httpOnly cookies flow automatically).
- **Backend:** Express + Mongoose (TypeScript, run via `tsx`). Port 4100.
- **Auth:** JWT in httpOnly cookies (`admin_access` / `admin_refresh`),
  **admin-only login gate** (non-admin credentials are rejected + logged).
- **Shared contracts:** `@admin/shared` workspace package.

## Responsibilities

Admin **owns** (writes):

| Domain | Collection |
|---|---|
| Users, roles, activation, password reset, bulk import | `users` |
| Departments (CRUD) | `departments` |
| Cells (CRUD, coordinator/officer assignment) | `cells` |
| System settings (singleton) | `settings` |
| Active sessions (list/revoke/force-logout) | `sessions` |
| Security events | `securityEvents` |

Admin **reads** (never writes): `students`, `applications`, `advertisements`,
`trainings`, `internships` (analytics/reports/roster), and the shared
`notifications` / `auditLogs` / `emailLogs`.

Admin **never** owns/writes: applications, advertisements, trainings, student
profiles, documents, or any internship-workflow collection.

## Ownership boundary (the law)

> Only the owning backend writes a collection. Admin writes **only** governance
> collections; it reads workflow collections for analytics/reporting and never
> mutates them.

Admin is the **system-of-record governor** for the shared `auditLogs` (all four
portals append; Admin reads/reports) and provisions the accounts the other three
portals authenticate (`users`, role `internship_cell`/`coordinator`/`student`;
`cells` linked to coordinators).

## Cross-portal provisioning

- Creating a **coordinator** user + linking a `cell` (`cells.coordinatorId`) is
  what the Coordinator Portal authenticates against.
- Creating an **internship_cell** officer is what the TEC Portal authenticates
  against (cell creation auto-provisions one — see MAINTENANCE for the plaintext
  credential note).
- **Student** accounts self-register (Student Portal); Admin governs
  activation/deactivation/roles.

## Feature areas (all backed by MongoDB)

User management · Department management · Cell management · Analytics dashboard ·
Reports (users/departments/internships/selections/training/placements/emails/
security/audit) · Security dashboard (failed logins, sessions, events) · Audit
log viewer · Email monitoring · System settings · Impersonation (coordinator /
internship_cell only, audited).

## Folder structure

```
admin-internshipcell/
├── docs/
├── shared/                    # @admin/shared — constants, types, zod schemas
├── backend/src/
│   ├── config/                # env.ts, logger.ts
│   ├── db/                    # mongoose.ts, models.ts, departmentAliases.ts
│   ├── repositories/          # mongo/ (active) + json/ (legacy, see MAINTENANCE)
│   ├── controllers/           # auth, user, org, roster, monitoring
│   ├── services/              # analytics, audit, auth, cell, department, email,
│   │                          #   impersonation, notification, report, security,
│   │                          #   session, settings, user, context
│   ├── routes/                # index + auth, user, org, roster, monitoring
│   ├── middleware/            # auth (requireAuth/requireRole('admin')), validate,
│   │                          #   rateLimit, errorHandler
│   ├── utils/                 # auth, errors, ids, http, passwordPolicy,
│   │                          #   compatibility, sanitize
│   └── realtime/              # changeStream, io
└── frontend/src/              # Next.js App Router (dashboard, users, departments,
                               #   cells, analytics, audit-logs, security, settings,
                               #   emails, notifications, reports)
```

## Local development

```
# Backend
cd backend && npm install && cp .env.example .env   # set MONGODB_URI + JWT secrets
npm run seed:mongo                                   # seed the super-admin
npm run dev                                          # tsx watch → http://localhost:4100

# Frontend
cd ../frontend && npm install && npm run dev         # http://localhost:3100 (proxies /api)
```

See [API.md](./API.md), [ENVIRONMENT.md](./ENVIRONMENT.md),
[DATABASE.md](./DATABASE.md), [SECURITY.md](./SECURITY.md),
[MAINTENANCE.md](./MAINTENANCE.md).
