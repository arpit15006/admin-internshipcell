# Super Admin Portal (SAP)

The **command center** of the four-portal Internship Management System (Student · Coordinator ·
TEC · Admin), all sharing one MongoDB database (`parul_internship_system`). Governance,
security, monitoring, analytics, configuration, and system control — security-first and fully
auditable. Runs on **MongoDB** (`env.db = 'mongo'`).

Admin **owns** users, departments, cells, settings, sessions and security events, and **reads**
the workflow collections (students/applications/advertisements/trainings) for analytics and
reports. It never mutates the internship workflow.

> Single role: **Super Admin** (`role = admin`). Every non-auth route is admin-guarded.
> Runs on its own ports (backend **:4100**, frontend **:3100**).
>
> **Status: feature-complete and frozen** — bug fixes, dependency updates, and maintenance only.

## Documentation

| Doc | Contents |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Overview, responsibilities, ownership, provisioning, folder structure |
| [docs/API.md](docs/API.md) | Endpoints: auth, users, departments, cells, roster, analytics, reports, security, settings |
| [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md) | Every environment variable |
| [docs/DATABASE.md](docs/DATABASE.md) | Collections, indexes, relationships, read-only workflow access |
| [docs/SECURITY.md](docs/SECURITY.md) | Auth, admin gate, impersonation, rate limiting, validation, audit, residual risks |
| [docs/MAINTENANCE.md](docs/MAINTENANCE.md) | Applied changes, deferred cleanup, security backlog, invariants |

---

## Tech stack

| Layer | Tech |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind v4, shadcn/ui (Base UI), TanStack Query, TanStack Table, React Hook Form, Zod, Recharts, Framer Motion, lucide-react |
| Backend | Node.js, Express, TypeScript, Zod, JWT (HttpOnly cookies), bcrypt, Winston, Nodemailer, ExcelJS, pdf-lib |
| Shared | `@admin/shared` — Zod schemas + types + constants (single source of truth) |
| Data (now) | Writable JSON files via a repository pattern |
| Data (later) | MongoDB Atlas + Mongoose (drop-in via the same repository interfaces) |

## Layout

```
Admin_Portal/
├── package.json     # npm workspaces (shared + backend + frontend)
├── shared/          # @admin/shared — Zod schemas, types, enums
├── backend/         # Express API (routes → controllers → services → repositories)
└── frontend/        # Next.js 16 App Router admin console
```

---

## Quick start

Prerequisites: **Node 20+**, npm 10+.

```bash
# 1. Install everything (hoisted) from the repo root
npm install

# 2. Configure the backend
cd backend && cp .env.example .env && cd ..

# 3. Seed the mock database (admin + officers/coordinators/~500 students,
#    departments, cells, ads, applications, audit/email/security logs, sessions)
npm run seed

# 4. Start the backend (http://localhost:4100)
npm run dev:backend

# 5. In a second terminal, start the frontend (http://localhost:3100)
npm run dev:frontend
```

Open <http://localhost:3100> and log in (or click **Use demo credentials**):

```
Email:    admin@icmp.local
Password: ChangeMe@123
```

(Configurable in `backend/.env` via `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`.)

> Both portals can run at once — Cell Portal on :3000/:4000, Admin Portal on :3100/:4100.

---

## Modules (all 11 + enterprise extras)

| Module | What it does |
|---|---|
| **Dashboard** | 10 KPI cards + 5 charts (applications trend, department/status distribution, email & security analytics) |
| **User Management** | All roles (admin/officer/coordinator/student): create (auto temp password), edit, suspend/activate, reset password, **impersonate**, **force-logout**, soft delete |
| **Departments** | CRUD + archive + soft delete; coordinator assignment; user counts |
| **Cell Management** | Internship cells: assign officer + departments; CRUD + archive |
| **Analytics** | Chart-focused insights across the ecosystem |
| **Reports** | 7 report types (users, departments, internships, selections, emails, security, audit) → export **Excel / CSV / PDF** |
| **Audit Logs** | Immutable, append-only record of every action with before/after JSON diff |
| **Email Monitoring** | All system emails; view (iframe), **resend**, download HTML |
| **Security Center** | 5 security cards + events table (severity-coded) + **active sessions** with revoke; auto-alerts at 20 failed logins / 10 rate-limit hits |
| **Notifications** | System-wide activity feed |
| **System Settings** | General / Authentication / Email (SMTP) / Security thresholds |

**Enterprise extras:** session management (view/revoke/force-logout), impersonation (audit-logged), security alert thresholds, audit/report exports.

---

## Security (built in)

- **Auth:** bcrypt (≥12 rounds), JWT access (15 min) + refresh (7 days), HttpOnly + `SameSite=Strict` cookies, silent refresh-and-retry.
- **Admin-only:** every non-auth route is guarded by `requireAuth` + `requireRole('admin')`. Non-admins attempting login are blocked **and** logged as a security event.
- **Rate limiting:** 100 req / 15 min globally; 10 / 15 min on login — hits feed the Security Center.
- **Validation:** shared Zod schemas validate + **whitelist** every endpoint (Mongo-injection-safe).
- **XSS:** rich-text sanitized with DOMPurify before persistence.
- **Error handling:** clients get `{ "success": false, "message": "Something went wrong" }` for 500s — no stack/DB leaks. Full errors → Winston.
- **Logging:** `error.log`, `combined.log`, `audit.log`, **`security.log`** (in `backend/logs/`).
- **Audit + security events:** every governance action is audited; logins, role changes, suspensions, resets, rate-limits, impersonation are recorded as security events with severity.

---

## API routes (admin-guarded except auth)

```
POST /api/auth/login | /logout | /refresh   GET /api/auth/me   POST /api/auth/change-password
GET  /api/dashboard
GET/POST/PATCH/DELETE /api/users  + /:id/status | /reset-password | /impersonate | /force-logout
GET/POST/PATCH/DELETE /api/departments  + /:id/archive
GET/POST/PATCH/DELETE /api/cells        + /:id/archive
GET  /api/analytics/{dashboard|applications|departments|emails|security}
GET  /api/reports/{users|departments|internships|selections|emails|security|audit}
GET  /api/reports/:type/export?format=excel|csv|pdf
GET  /api/audit-logs
GET  /api/emails    GET /api/emails/:id    POST /api/emails/resend/:id
GET  /api/security/{dashboard|events|sessions}   POST /api/security/sessions/:id/revoke
GET/PATCH /api/settings
GET  /api/notifications   PATCH /api/notifications/:id/read | /read-all
```

---

## Switching to MongoDB later

All data access goes through repository interfaces (`backend/src/repositories/types.ts`).
Add Mongoose models + `MongoXRepository` implementations and flip the factory in
`backend/src/repositories/index.ts` when `env.db === 'mongo'` (branch already stubbed).
No controllers/services/frontend change. IDs are opaque strings, so ObjectIds slot in.

---

## Scripts (from repo root)

| Command | What |
|---|---|
| `npm install` | Install all workspaces (hoisted) |
| `npm run seed` | Seed/reset the mock database |
| `npm run dev:backend` | Express API (`:4100`) |
| `npm run dev:frontend` | Next.js app (`:3100`) |
| `npm run build:frontend` | Production build |
