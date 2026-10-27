> **Stale reference (written Jul 2026).** Parts of this file no longer match the code. Read `SYSTEM.md` and `AGENTS.md` at the repo root first; where they disagree, the code wins, then `SYSTEM.md`.

# Admin Portal — Database

Shared database `parul_internship_system`. Documents keep a string `id`; Mongo
`_id`/`__v` stripped by `toJSON`/`toObject`. Models in `backend/src/db/models.ts`.

## Collections

| Collection | Access | Owner |
|---|---|---|
| `users` | **read + write** | Admin (student create is Student-owned) |
| `departments` | **read + write** | Admin |
| `cells` | **read + write** | Admin |
| `settings` | **read + write** (singleton) | Admin |
| `sessions` | **read + write** | Admin |
| `securityEvents` | **read + write** (append) | Admin |
| `auditLogs` | read (governor) | shared append |
| `emailLogs` | read + resend | shared |
| `notifications` | read + mark | shared model |
| `students` / `applications` / `advertisements` / `trainings` / `internships` | **read only** (analytics/reports/roster) | Student / TEC / Coordinator |

## Key documents (owned)

- **users:** `id`, `name`, `email` (indexed), `role` (`admin`/`internship_cell`/
  `coordinator`/`student`), `department`, `status` (`active`/`suspended`),
  `passwordHash`, `lastLoginAt`, `isDeleted`/`deletedAt`, `failedLoginAttempts`,
  `lockoutUntil`, `createdAt`, `updatedAt`. Indexes: `{role,status}`,
  `{isDeleted,status}`, `email`.
- **departments:** `id`, `name`, `code`, `coordinatorId`/`coordinatorName`,
  `status`, `userCount`, `isDeleted`.
- **cells:** `id`, `name`, `officerId`/`officerName`, `departments[]`, `status`,
  `loginId`/`loginPassword` (see SECURITY — plaintext, flagged).
- **settings:** singleton `{ general, auth, email, security }`.
- **sessions / securityEvents:** session + security telemetry.

## Relationships

- `departments.coordinatorId` → `users.id` (role coordinator).
- `cells.coordinatorId`/`officerId` → `users.id`.
- `users` (role=student) ↔ `students` (1:1, `users.studentId`), governed by Admin
  for activation but owned by the Student Portal for profile data.

## Transactions

Governance writes are single-document updates (atomic). Bulk import iterates
per-user with per-row validation + audit.

## Event synchronization

Admin is **read-only** over workflow collections — it does not project or emit
workflow events. Its `realtime/changeStream.ts` + `io.ts` broadcast DB changes to
the Admin dashboard so analytics/security views update live when any portal
writes. Analytics/reports read the shared collections (via the compatibility
aggregation layer) at request time.
