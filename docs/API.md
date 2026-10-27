> **Stale reference (written Jul 2026).** Parts of this file no longer match the code. Read `SYSTEM.md` and `AGENTS.md` at the repo root first; where they disagree, the code wins, then `SYSTEM.md`.

# Admin Portal — API Reference

Base: `/api` (Next.js rewrites same-origin to the Express backend on port 4100).
Envelope: `{ success, data? }` on success, `{ success:false, error, message }` on
failure. Auth via httpOnly cookies. **Every non-auth route requires role `admin`.**
Errors: **400/422** validation, **401** unauthenticated, **403** non-admin,
**404** not found, **409** conflict, **429** rate limited, **500** generic.

## Auth
| Method | Route | Auth | Purpose |
|---|---|---|---|
| POST | `/auth/login` | public (rate-limited) | Admin login (admin-only gate; non-admin → security event) |
| POST | `/auth/refresh` | refresh cookie | Rotate tokens |
| GET | `/auth/me` | admin | Current admin |
| POST | `/auth/logout` | admin | Clear session |
| POST | `/auth/change-password` | admin | Change password |
| POST | `/auth/stop-impersonating` | admin | Exit impersonation |

## Users (owned)
| Method | Route | Purpose |
|---|---|---|
| GET | `/users` | List (search / filter / pagination) |
| GET | `/users/roster-search` | Typeahead |
| POST | `/users` | Create |
| GET/PATCH/DELETE | `/users/:id` | Read / update / soft-delete |
| POST | `/users/:id/status` | Activate / deactivate |
| POST | `/users/:id/reset-password` | Reset password |
| POST | `/users/:id/impersonate` · `/users/:id/force-logout` | Impersonate / force logout |
| POST | `/users/bulk-import` · `/users/bulk-status` | Bulk operations |

## Departments & Cells (owned)
| Method | Route | Purpose |
|---|---|---|
| GET/POST | `/departments` | List / create |
| GET/PATCH | `/departments/:id` | Read / update |
| POST/DELETE | `/departments/:id/archive` · `/departments/:id` | Archive / delete |
| GET/POST | `/cells` | List / create (auto-provisions officer) |
| GET/PATCH | `/cells/:id` | Read / update (assign coordinator/officer, capacity, status) |
| POST/DELETE | `/cells/:id/archive` · `/cells/:id` | Archive / delete |

## Roster (read-only, sibling-owned)
| Method | Route | Purpose |
|---|---|---|
| GET | `/students` | Live student roster (Student-owned) |
| GET | `/internships` | Live internship roster (TEC-owned) |

## Monitoring — analytics / reports / security / audit / emails / settings
| Method | Route | Purpose |
|---|---|---|
| GET | `/analytics/dashboard` · `/analytics/{applications,departments,emails,security}` | Analytics (all from MongoDB) |
| GET | `/reports/{users,departments,internships,selections,training,placements,emails,security,audit}` | Report tables |
| GET | `/reports/:type/export?format=` | Excel / CSV / PDF export |
| GET | `/audit-logs` | Audit log viewer |
| GET | `/emails` · POST `/emails/resend/:id` · GET `/emails/:id` | Email monitoring |
| GET | `/security/dashboard` · `/security/events` · `/security/sessions` · POST `/security/sessions/:id/revoke` | Security dashboard |
| GET/PATCH | `/settings` | System settings (SMTP password masked) |
| GET | `/notifications` · PATCH `/notifications/read-all` · `/notifications/:id/read` | Notifications |
| GET | `/dashboard` | Global dashboard |

## Health
| Method | Route | Auth |
|---|---|---|
| GET | `/api/health` | public |
