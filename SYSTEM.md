# Internship Management System — System Handbook

> **Read this first.** This is the one authoritative description of the whole
> system: four portals, one database, one server. It was written from the code
> as of 27 Oct 2026 and is meant for coding agents and new developers.
>
> * An **identical copy** lives at the root of all five repositories
>   (`internship_officer`, `admin-internshipcell`, `Parul-Student-Portal`,
>   `Parul-respective-cell-portal`, `deploy`). The copy in **`deploy/`** is the
>   master. When you change a cross-portal fact, update all five copies in the
>   same piece of work.
> * Each repo's `docs/` folder and `README.md` were written earlier, mostly in
>   July 2026, and are **stale in many places**. Where they disagree with this
>   file or with the code, **the code wins, then this file**.
> * Each repo also has an `AGENTS.md` with the facts specific to that portal.

---

## 1. What the system does

Parul University's **Internship Cell** runs internal internships: students
intern inside university departments (Admission Cell, HR, IQAC Cell, and so
on). The system takes a student from an advertisement to a completed
internship.

```
Internship Cell posts an ad ─► student applies ─► Internship Cell interviews
  ─► selects and routes the student to ONE placement department
  ─► that department's coordinator trains and evaluates the student
  ─► Internship Cell issues the offer letter (Ready To Join) ─► Joined
  ─► Internship Completed (certificate is issued physically, on paper)
```

Four user groups means four portals. Each portal is a **separate repository**
with its own backend and frontend. All four share **one MongoDB database**.

---

## 2. The four portals and the deploy repo

| | Internship Cell ("TEC") | Admin | Student | Coordinator |
|---|---|---|---|---|
| Repo | `internship_officer` | `admin-internshipcell` | `Parul-Student-Portal` | `Parul-respective-cell-portal` |
| GitHub | `arpit15006/…` | `arpit15006/…` | `Harsh-Shrivastava1/…` | `Harsh-Shrivastava1/…` |
| Who logs in | Internship Cell officers (role `internship_cell`) | Administrators (role `admin`) | Students (role `student`, self-signup) | Department coordinators (role `coordinator`) |
| Backend | TypeScript Express, `backend/` | TypeScript Express, `backend/` | CommonJS Express, `server/` | CommonJS Express, `server/` |
| Frontend | Next.js 16.2.9 + React 19, `frontend/` | Next.js 16.2.9 + React 19, `frontend/` | Vite + React 19 SPA, `src/` | Vite + React 19 SPA, `src/` |
| Shared code | `shared/` (`@icmp/shared`: Zod schemas, types, constants) | `shared/` (`@admin/shared`) | — | — |
| Dev ports (API / UI) | 4000 / 3000 | 4100 / 3100 | **5002** / 5173 | 5001 / 5174 |
| Production URL | `https://cell.internship.paruluniversity.ac.in` | `https://admin.internship.paruluniversity.ac.in` | `https://student.internship.paruluniversity.ac.in` | `https://coordinator.internship.paruluniversity.ac.in` |
| PM2 processes | `tec-backend` (fork ×1), `tec-frontend` | `admin-backend` (fork ×1), `admin-frontend` | `student-backend` (cluster ×2) | `coordinator-backend` (cluster ×2) |
| Realtime | Socket.IO + change stream | Socket.IO + change stream | change-stream watcher (notifications); UI refreshes via `useLiveLoad` | UI refreshes via `useLiveLoad` |

* **"TEC"** is the old internal name of the Internship Cell portal ("Technical
  Events Cell"). It survives in identifiers such as `tec-backend`, the
  `Returned to TEC Cell` status key and env names. **User-facing text must say
  "Internship Cell"** (see §12).
* **`deploy`** (`arpit15006/deploy-internshipportal`) holds no app code. It
  contains the PM2 file, the Nginx config, `redeploy.sh`, `make-env.sh` and the
  runbooks. See §10.
* The Student portal uses port **5002**, not 5000, in dev because macOS
  AirPlay holds :5000.
* The repos are currently **public**, by the owner's choice. Never commit
  secrets, real `.env` files or personal data.

```
                         ┌───────────── one VPS (Nginx + PM2) ─────────────┐
 student.*  ──► Nginx ──►│ dist/ (Vite SPA)      /api ─► student-backend :5002│──┐
 coordinator.* ─► Nginx ─►│ dist/ (Vite SPA)      /api ─► coordinator-backend :5001│─┤
 cell.*     ──► Nginx ──►│ tec-frontend :3000    /api,/socket.io ─► tec-backend :4000│─┤──► MongoDB
 admin.*    ──► Nginx ──►│ admin-frontend :3100  /api,/socket.io ─► admin-backend :4100│─┘   replica set rs0
                         └──────────────────────────────────────────────────┘    DB internship_management
 The Student SPA also calls cell.*/api (apply, withdraw, document download)
 and coordinator.*/api (training documents) directly, with a Bearer token.
```

---

## 3. The shared database

* **Name:** `internship_management`, in **both** production and dev.
  * Every backend's code default is the old name `parul_internship_system`.
    **Always set `MONGODB_DB_NAME`.**
* **Production:** a self-hosted `mongod` on the VPS, run by the `devops` user,
  listening on `127.0.0.1:27018`. It is a **replica set `rs0`** with auth on
  (`authSource=internship_management`).
  * The replica set is mandatory: change streams and the Student signup
    transaction need it.
* **Dev:** a MongoDB Atlas cluster, also named `internship_management`. It is a
  free M0 tier, so expect occasional `SSL alert number 80` handshake flakes.
  Every backend retries the connection 8 times with backoff.
* **IDs** are string `id` fields such as `USR-…`, `ST-…` or `APP-…`, not
  ObjectIds. Users and students are linked 1:1 via `users.studentId` ↔
  `students.id` and `students.userId`.

### Collections, owners and writers

**Ownership law:** one business operation has one owner backend. A backend
writes only its own collections; other portals learn about changes through
change streams. The sanctioned exceptions are listed in the table.

| Collection | Owner | Other writers (sanctioned exceptions) | Readers |
|---|---|---|---|
| `users` | Admin (admin, `internship_cell`, coordinator accounts) | **Student** creates role=`student` at signup, sets verify/reset tokens and deletes abandoned unverified signups. **Every portal** writes its own user's `lastLoginAt` and own `passwordHash`. | all |
| `students` | Student (profile) | **Admin**: only `institute`/`department` (origin fix) and `enrollmentNumber` release on delete | all |
| `advertisements` | TEC | Admin: `status` → Closed/Archived only | all |
| `applications` | TEC (whole lifecycle) | **Coordinator**: only the commands `Rejected by Department`, `Terminated` and `Internship Completed`. TEC's change-stream projector never overwrites these. | all |
| `trainings` | Coordinator | — | TEC, Admin, Student |
| `departments` (78 administrative) | Admin | — | TEC (dropdown, routing), Student (fallback list) |
| `institutes` (39 → 211 academic departments) | Admin | — | Student (signup), Admin |
| `settings` (singleton `{_key:'singleton'}`) | Admin | — | all (SMTP config) |
| `notifications` | shared, one model | each portal creates rows for its recipients and marks only its own scope read | all |
| `auditLogs` | shared, append-only | all | Admin |
| `emailLogs` | shared, append-only | all | Admin (Email Monitoring) |
| `emailTemplates` | TEC (Emails → Templates edits) | — | TEC mailer |
| `problemLogs` | shared, append-only (every backend via `utils/problemLog`) | writers bump `count`/`lastAt` on repeats | Admin (Problem Log); TTL 180 d |
| `incidents` | Admin (Problem Log → Incident history; built-in entries seeded at startup, insert-only) | — | Admin |
| `securityEvents`, `sessions` | Admin | — | Admin |
| `rateLimits` | Student, Coordinator (cluster-shared rate-limit counters, TTL) | — | — |
| `cells`, `internships` and alias collections | **legacy** — `cells` became `departments` and `internships` was merged into `applications` | — | compatibility read layers only |

Notes:

* **Legacy alias collections.** The TEC and Admin backends still read through
  compatibility layers in `utils/compatibility.ts`. These union legacy alias
  collections (`studentApplications`, `admins`, `cellUsers`, `alerts` and so
  on) and dedupe the results by `id`.
  * Writes always go to the primary collection.
  * TEC filters, sorts and paginates in memory after full scans. This is fine
    at current scale but will not scale indefinitely.
* **Schema strictness.**
  * TEC and Admin models in `backend/src/db/models.ts` are mostly **strict**.
    An undeclared field is **silently dropped** on write: declare it first.
    TEC `applications` and `students` are `strict:false`.
  * The Student and Coordinator models are mostly empty `strict:false`
    schemas over the same collections.
* **Audit retention.** `auditLogs` rows expire through a TTL index on
  `expireAt`. `AUDIT_RETENTION_DAYS` defaults to 730.
  * The old "keep last 500 rows" cap was **removed** because public endpoints
    could have used it to evict Admin audit rows.
  * **Successful student logins are deliberately not audited.**
* **Email log retention** (Nov 2026). `emailLogs` rows used to be kept
  forever.
  * **New rows:** every backend now stamps `expireAt` (sent +
    `EMAIL_LOG_RETENTION_DAYS`, default 730). The TTL index on
    `emailLogs.expireAt` is created by the TEC and Admin models at startup.
  * **Older rows:** they have no `expireAt` and are kept. To give them the
    same 730 days, run this once against the database (after a backup):

    ```
    db.emailLogs.updateMany({ expireAt: { $exists: false } },
      [{ $set: { expireAt: { $dateAdd: { startDate: { $dateFromString: { dateString: "$sentAt" } }, unit: "day", amount: 730 } } } }])
    ```
* **Indexes worth knowing:**
  * `applications`: partial unique index on `{advertisementId, studentId}`
    (prevents double-apply).
  * `students.enrollmentNumber_unique`: partial unique index on string values,
    so released (`null`) numbers don't collide.
  * `users.email`: unique.

---

## 4. Identity and security

| | TEC | Admin | Student | Coordinator |
|---|---|---|---|---|
| Login | email + password, role `internship_cell` | email + password, role `admin` only | enrollment no. **or** email + password | email + password, role `coordinator` |
| Cookies (httpOnly) | `icmp_access` 15m / `icmp_refresh` 7d | `admin_access` / `admin_refresh` (+ impersonation cookie) | `student_access` / `student_refresh`; the SPA also keeps the access token in localStorage (`student_access_token`) and sends it as `Authorization: Bearer` | `coordinator_access` / `coordinator_refresh` |
| Sessions | stateless JWT | **session rows** (`sessions`): revocable, force-logout | stateless JWT | stateless JWT |
| Lockout | — | after N failures (`settings.security.accountLockThreshold`, default 5) the account is **suspended** until an admin reactivates it | — | — |
| Login rate limit (app) | 50 / 15 min / IP | 50 / 15 min / IP | 500 / 15 min / IP (campus NAT), Mongo-backed so it is shared across cluster workers | 100 / 15 min / IP, Mongo-backed |

* **Shared student JWT.** The Student backend signs access tokens with
  `JWT_ACCESS_SECRET`. The TEC and Coordinator backends verify them with
  `STUDENT_JWT_ACCESS_SECRET`, which **must hold the same value**. This lets a
  student call:
  * TEC: `POST /api/applications` (apply), `DELETE /api/applications/:id`
    (withdraw, only while `Applied`) and
    `GET /api/applications/:id/documents/:type` (`application-pdf`,
    `offer-letter`). All three check that the application belongs to the
    caller.
  * Coordinator: `GET /api/student/attendance-form/:applicationId` and
    `GET /api/student/training-application/:applicationId`.
* **CSRF / Origin guard (all four backends).** Every non-GET request must carry
  an `Origin` (or `Referer`) on the allowlist (`FRONTEND_ORIGIN(S)`,
  `STUDENT_ORIGIN`). A request **with no Origin is rejected with 403**, so
  `curl` tests need `-H 'Origin: <allowed origin>'`.
* **Cookie `SameSite`** comes from `COOKIE_SAMESITE`. Production uses `strict`
  because each portal is same-origin with its own `/api`, and the
  `*.paruluniversity.ac.in` subdomains are same-site. Render/Vercel testing used
  `none` (which forces `Secure`).
* **Nginx adds** per-IP limits (`/api` 30 r/s; auth paths 10 r/min) and the
  security headers.
* **Student signup and activation:**
  * **Signup rules.** The email must be exactly
    `<enrollment number>@paruluniversity.ac.in` (Dec 2026, owner decision):
    the signup form fills it in from the enrollment number and the field is
    read-only; the server (`authService.validateRegister`) refuses any other
    address. The Institute → Department pair must exist in `institutes`.
  * **The email cannot be changed afterwards.** Student `PATCH /me/profile`
    refuses a different email (400) and ignores the same one. Accounts made
    before this rule keep their old address.
  * **On signup.** `users` + `students` are created in one transaction with
    `emailVerified:false` and a **24 h** verification link, sent with the
    `welcome` template. The response is `202` and creates no session.
  * **Login of an unactivated account.** The password is checked **first**,
    then a 403 says "Your account is not activated yet…". The response never
    reveals whether the account is activated to someone without the password.
  * **Re-signup with the same email or enrollment while unactivated:**
    * While the link is live, the signup is refused with "…sign up again in
      about N hours" and the student is pointed to **Resend activation link**
      (`/verify-email` with no token).
    * Once the link has expired, the abandoned account is hard-deleted and the
      new signup replaces it.
  * **Resend** issues a fresh 24 h link, and the older links stop working.
    * At most **one resend per account every 2 minutes**. The check and the
      new token are one atomic update, so simultaneous clicks send one mail.
      This protects the Gmail daily quota, which stops all mail when used up.
    * Inside the window nothing is sent, but the reply is the same as always,
      so it never reveals whether an address is registered.
    * Deleted rows are skipped, so a student who signs up again after an
      Admin delete gets the link.
  * **Forgot password** emails a 30-minute single-use reset link.
* **Admin user management:**
  * Admin creates admin, Internship Cell and coordinator users. Students are
    **never** created by Admin.
  * Deleting a user is a **soft delete** (`isDeleted`, `deletedAt`, suspended,
    sessions revoked).
  * Deleting a student also releases the enrollment number (`null`) so the
    person can sign up again. Lookups everywhere prefer live rows over deleted
    ones.
* **Permanent delete** (Admin → User Management → "Delete permanently"). It is
  available for any role except admin, and an admin cannot purge their own
  account.
  * **Student: removed from everywhere** (owner decision, Dec 2026):
    * **Accounts and data:** this account, plus any older soft-deleted
      accounts with the same email (or found through the enrollment number on
      old applications). Also their profile, every application, and every
      training, including ones detached by Undo rejection
      (`formerApplicationId` / `formerStudentId`). Legacy alias collections
      are included.
    * **Logs:** notifications to them and about them; email logs to them or
      about them, including the stored mail HTML; every audit entry and
      security event that mentions any of their ids, email or enrollment
      (bulk entries too); sessions and rate-limit rows.
    * **Files:** the PDFs TEC (`TEC_STORAGE_DIR`) and the Coordinator portal
      (`COORDINATOR_STORAGE_DIR`) generated, by stored path and by file name.
    * **Problem Log rows stay**, with the mention replaced by
      `[deleted student]`.
    * **Matching is by ids, emails and enrollment number only, never by
      name**, so another student with the same name is untouched.
    * **What remains:** one anonymous `USER_PURGED` audit entry (entityId
      `deleted-student`, which admin, when, counts) and an anonymous admin
      notification.
    * **Out of reach:** manual database dumps taken earlier, and mails already
      delivered to inboxes.
  * **Coordinator:** the user, notifications and sessions; their department is
    freed. The audit entry keeps the name.
  * **Internship Cell officer:** the user and sessions. Their ads stay.
  * **Ownership:** this is the one sanctioned cross-collection write by Admin
    (`backend/src/services/userPurgeService.ts`).
* **Student and Coordinator SPA sessions** (Nov 2026). Before this, the
  Student logout cleared only the screen (the token in localStorage and the
  refresh cookie survived, so a reload signed the student back in). The
  Coordinator SPA trusted a session saved in localStorage and never renewed
  it, so after 15 minutes it stayed "logged in" with empty pages.
  * **401 handling:** each `lib/apiClient.ts` answers a 401 with one shared
    `POST /auth/refresh` and a retry. If the refresh fails, it fires
    `pu:session-expired`; the SPA clears the session and shows the login
    page with "Your session has ended".
  * **Excluded from renewal:** `/auth/*` calls such as login, where a 401
    means a wrong password. `/auth/me` and `/auth/logout` still renew.
  * **Session checks:** the Coordinator checks its saved session with
    `/auth/me` on load. Both SPAs re-check it when the tab regains focus,
    at most once a minute.
  * **Server side:** `/auth/me` and `/auth/refresh` return **401** for a
    deleted or suspended account (Student `authService.getProfile`,
    Coordinator `utils/identity.loadCoordinator`).
  * **Logout** ends the session on the server too.
* **Fresh data in the Student and Coordinator SPAs.** These SPAs have no
  sockets, because they are clustered without sticky sessions. Instead, each
  list page loads its data through `src/hooks/useLiveLoad.ts`:
  * on mount;
  * when the tab regains focus;
  * right after any successful write by the SPA (`apiClient` fires
    `pu:data-changed`);
  * every 20 s (Student) or 15 s (Coordinator) while the tab is visible.

  Background refreshes keep the page on screen, with no spinner. Pages with
  forms (apply, start training, evaluation, and Profile while it is being
  edited) pause the background refreshes.
* **Public internship pages** (Dec 2026, Student portal). Visitors can browse
  the openings and read an internship without an account.
  * **Routes:** `/` sends a signed-out visitor to `/internships`.
    `/internships` and `/internships/:id` are public, with a slim public
    header (`layouts/PublicLayout.tsx`). Signed-in students get the usual
    sidebar on the same pages (`OpenLayout` in `App.tsx`).
  * **API:** Student `GET /api/advertisements[/:id]` use `optionalAuth`
    instead of a student login. A visitor gets the same advert **without**
    the Internship Cell contact person/email. A bad or expired token counts as
    a visitor (no 401).
  * **Apply as a visitor** goes to `/login?next=/internships/<id>/apply`. After
    sign in the student lands on that application form.
  * **New account:** the `next` travels through `/register` into the
    verification email. The server adds `&next=` to the link, accepting only
    `/internships/<id>[/apply]`. After verifying, "Go to sign in" carries it,
    so it works even when the mail is opened on another device.
  * **Same browser:** `src/lib/returnTo.ts` also keeps it for 24 h. It is
    cleared on the next successful sign in.
  * Any other protected page opened while signed out returns there after sign
    in. Only in-app paths are accepted as `next`, so there is no open redirect.
* **Admin lockout guard** (Nov 2026). An admin cannot delete, suspend or
  demote their own account, and no change (single or bulk) may leave zero
  active admins; the hidden break-glass account does not count.
* **Problem Log** (Admin sidebar, Nov 2026). One place for everything that
  goes wrong, no files:
  * **Problems:** every `logger.warn`/`logger.error` in all four backends goes
    to `problemLogs` through `utils/problemLog` (TS in TEC/Admin, JS in
    Student/Coordinator; keep the `KNOWN_CAUSES` lists in step). A matched
    known error carries a plain-language **likely cause** and **check / fix**
    (DNS, Gmail login, Gmail limit, MongoDB down, mail blocked outside
    production, disk, memory, …). Repeats within 10 min raise `count`.
    While MongoDB is down entries wait in memory (200) and are written on
    reconnect. On in production; elsewhere set `PROBLEMS_LOG=on`.
  * **Incident history:** what went wrong in production, why, how it was fixed.
    Admins add/edit/delete entries (audited `INCIDENT_*`); the history up to
    30 Nov 2026 is seeded by `services/problemService.ts`.
* **Break-glass admin.** `npm run seed:breakglass` creates an admin hidden from
  User Management. Its credentials are handed to the university directly.

---

## 5. Application lifecycle (the core cross-portal flow)

Canonical statuses (TEC `shared/constants.ts`): `Applied`,
`Interview Scheduled`, `Selected For Training`, `Training In Progress`,
`Training Completed`, `Rejected`, `Ready To Join`, `Joined`,
`Rejected by Department`, `Terminated`, `Internship Completed`.

| Step | Status change | Who / where | Side effects |
|---|---|---|---|
| Apply | → `Applied` | Student SPA → **TEC** `POST /api/applications` | Ad must be Published. `minCGPA` is checked against the self-reported CGPA. Duplicates are refused (409). Generates the application PDF. Emails `application_submitted` (PDF attached) to the student. |
| Withdraw | deleted | Student → TEC | Only while `Applied`; hard delete |
| Shortlist | `Applied` → `Interview Scheduled` | TEC officer | Stores interview details; optional `interview_scheduled` email. Bulk shortlist uses today + 7 days, 10:00, "Internship Cell Office". |
| Reject | → `Rejected` | TEC officer | Reason required (enum); optional email |
| Interview complete (**Round 1**) | `Interview Scheduled` → `Selected For Training` | TEC officer | **Sets `assignedDepartment`**: picked from **all** active administrative departments in a searchable dropdown (since Nov 2026 ads carry no placement department) and validated against `departments`. This is the student's **post department** from then on. Emails `selected_for_training`. The student now appears in that department's Coordinator portal. |
| Training starts | → `Training In Progress` | **Coordinator** writes `trainings` (ACTIVE) → **TEC change stream** projects the status | The projector only advances statuses and never clobbers later ones. `trainings.duration` is in **days** (1–365), shown as "N days" everywhere; the training application PDF's end date is start + days − 1. |
| Training completes | → `Training Completed` | Coordinator writes `trainings` (COMPLETED, plus evaluation) → TEC projects | `training_completed` email to the Internship Cell inbox (`COORDINATOR_EMAIL`) |
| Ready to join | `Training Completed` → `Ready To Join` | TEC officer | Requires the training to be COMPLETED with feedback, attendance and a recommendation. Stores joining details. Emails the **offer letter PDF** (`offer_letter`). |
| Mark joined | `Ready To Join` → `Joined` | TEC officer | `student_joined` email to the Internship Cell inbox |
| Rejected by Department | from Selected For Training / Training In Progress / Training Completed / Ready To Join | **Coordinator** (pre-join; reason mandatory) | Cancels active trainings; notifies the student + Internship Cell, by email and in-app |
| Terminate | `Joined` → `Terminated` | **TEC or Coordinator** (reason mandatory) | Notifies the student + Internship Cell + department |
| Complete internship | `Joined` → `Internship Completed` | TEC or Coordinator | `internship_completed` email. The certificate is **physical**: the generator exists in TEC but is unused. |

After any closing status the student **may apply to other internships**.

**Student application form prefill** (Dec 2026, `src/pages/ApplicationForm.tsx`):

* Same form and layout as before. Every field the student filled earlier
  starts filled in: from the **profile** first, then from the student's
  **latest application** for anything the profile lacks.
* Fields stay editable as before; date, institute, department, position and
  the Parul email (the account email, Dec 2026) stay read-only.
* Tasks, additional statement, references, declaration and signature always
  start empty.
* On submit the personal and academic values are saved to the profile, as
  before (degree and passing year included, now that the server keeps them).
* **Free-text limits** (Dec 2026): "Tasks you can perform" max **500** and
  "Additional statement" max **250** characters (`APPLICATION_TEXT_LIMITS` in
  TEC `shared/constants.ts`; the Student form uses the same numbers, with a
  live counter). TEC apply returns 422 above them.
  * **English only:** emoji and non-Latin scripts (Hindi, …) are removed as
    the student types, and again by TEC apply before saving: the PDFs use a
    standard font (WinAnsi) that cannot print them.
  * **One page:** both the TEC application PDF and the Student client PDF
    measure the room above References → Signature and shrink the font
    (down to 7.5 / 7 pt) to fit; only older, longer applications get cut,
    with "…". The client PDF used to cut at 4 and 3 lines; the TEC PDF ran
    over the signature or off the page.
  * The TEC renderer passes every drawn string through `printable()`. One
    emoji or Hindi letter anywhere used to throw, so the application mail went
    without its PDF and the officer download failed.

**Undo rejection** (Nov 2026, TEC → Rejection page, row menu or bulk):

* **Statuses:** `Rejected`, `Rejected by Department` and `Terminated` all go
  back to `Interview Scheduled` (the Shortlisted page). The earlier interview
  date and time are kept; if there was none, the application has no date.
* **Reset fields:** `assignedDepartment`, `interviewResult`, `joiningDetails`
  and `trainingId` are cleared, so the application restarts from Round 1.
* **Trainings:** any training on the application is **detached**:
  `applicationId`/`studentId` move to `formerApplicationId`/`formerStudentId`
  and `supersededAt` is set. This is TEC's one sanctioned write to
  Coordinator-owned `trainings`. Coordinator and Admin training lists skip
  `supersededAt` rows, so the department can start a fresh training after
  Round 1.
* **The student is not told.**
  * There is no email.
  * TEC deletes the student's notifications for the reset stages.
  * The Student watcher creates no notification while the last timeline entry
    is `rejection_undone`.
  * The Student portal hides the reversed steps from the student's timeline.
* **History:** the officer timeline and the audit log
  (`APPLICATION_REJECTION_UNDONE`) keep the full history.

**TEC list pages** (Nov 2026):

| Page | Statuses |
|---|---|
| Applications | **every** status; the current status shows under the applied post |
| Shortlisted | `Interview Scheduled` |
| Training | Selected for Round 2, Training In Progress, Training Completed |
| Ready to Join | Ready To Join (columns: joining date and reporting venue from the offer letter) |
| Joined | Joined, Internship Completed |
| Rejection | Rejected, Rejected by Department, Terminated |

* Row menus and bulk buttons show only the actions valid for the selected rows.
* **One student, several posts (Dec 2026):** when the student applied to more
  than one post, the application page starts with an **Applications** card
  (`components/applications/student-applications.tsx`). The open application
  comes first and expanded, the others below, collapsed (shadcn Collapsible).
  Each row shows the post, post department, status and the date that status
  was set; ⋮ offers only **Reject** / **Undo rejection**; expanding shows
  that application's stage cards (`application-detail-cards.tsx`). The API
  (`GET /api/applications/:id`) returns `otherApplications`, matched on the
  stored `studentId` / `userId` / `enrollmentNumber`. With one application the
  page is unchanged.
* Shortlisted has no Post Dept column or filter: the post department is picked
  at Round 1, so it is always empty there.
* **Profile edits:** when a student edits their profile after applying, TEC
  shows (and prints in the application PDF) the profile's current values over
  the submitted form (`backend/src/utils/liveProfile.ts`). The stored form is
  never rewritten.

**Timeline step names (Dec 2026)**, the same in TEC and the Student portal
(applied at display time, so old entries read the same): Application
Submitted → Interview Scheduled → **Round 1 Complete** → **Round 2 — Training
Started** → **Round 2 — Training Completed** → Ready to Join (Offer Letter
Issued) → Joined → Internship Completed. The Student stepper shows only these
steps ("Joining" covers Ready To Join and Joined); the unused Under Review,
Interview Completed, Assigned to Respective Cell, Training Assigned and
Returned to Internship Cell steps were removed. The TEC **Audit History**
uses the same words and also lists the Coordinator's training audit entries
(started, schedule updated, evaluation, completed). Students see a fixed
message for Internship Completed (the stored text names the officer).

**Display names (Nov 2026).** The interview is **Round 1** and department
training is **Round 2**:

* The officer's "Complete Interview" action is labelled **Round 1**. Its dialog
  asks only for the training department and remarks; the server stores result
  "Pass" and decision "Select For Training".
* The status `Selected For Training` is **shown** as "Selected for Round 2"
  everywhere: badges, filters, timeline, emails, notifications, reports and
  the Student portal.
* The **stored value is unchanged**, because every portal matches on it. Use
  `applicationStatusLabel()` from TEC/Admin `shared/constants.ts` for display.

### Who reacts to what (change streams)

* **TEC backend** (`backend/src/realtime/changeStream.ts`):
  * Watches applications, ads, notifications, emailLogs, students, auditLogs,
    securityEvents, departments and **trainings**.
  * Emits Socket.IO `data:changed {resource, action, id}` events.
  * On `trainings` changes it **persists** `applications.status`
    (`projectTrainingStatus`). It sets `status` only, not `applicationStatus`;
    reads use `applicationStatus ?? status` and also overlay the training
    state at read time.
  * **Round 2 timeline entries (Dec 2026).** The same projector also pushes
    `training_in_progress` ("Round 2 — Training Started", at `startedAt`) and
    `training_completed` ("Round 2 — Training Completed", at `completedAt`)
    to `applications.timeline`, once each (atomic `$nin` guard). Before this,
    Round 2 never appeared on the officer's or the student's timeline.
  * **Reconcile:** every time the stream starts (boot and each reconnect)
    `reconcileTrainings()` re-runs this for all ACTIVE/COMPLETED trainings
    that are not `supersededAt`, so events missed while the backend was down
    are caught up. Logged as "Training reconcile".
* **Admin backend** (`backend/src/realtime/changeStream.ts`): watches most
  collections and emits `data:changed` for React Query invalidation. It does
  not watch `institutes` or `settings`.
* **Student backend** (`server/utils/applicationWatcher.js`):
  * Watches `applications` update/replace events and creates **in-app
    notifications only**, from one message per status (`STATUS_MESSAGES`).
  * Deduplicated by `dedupeKey` `app:<id>:<status>`.
  * Runs only on PM2 instance 0; `WATCHER_ENABLED` overrides this.
  * `GET /me/notifications` also reconciles missed notifications.
* **Coordinator** has no watcher. It reads `applications` where
  `assignedDepartment` equals the coordinator's `users.department`.

> **TEC and Admin backends must stay PM2 fork × 1.** Two instances would
> double-process change events (duplicate status writes and duplicate emails)
> and break Socket.IO without sticky sessions. Student and Coordinator are
> stateless (the watcher is instance-gated) and are clustered.

### Documents

| Document | Generated by | When / how the student gets it |
|---|---|---|
| Application form PDF | TEC (`documentService.ts`, pdf-lib) on apply; the Student SPA can also render it client-side (`src/utils/generatePDF.ts`) | Attached to the `application_submitted` email; downloadable |
| **Offer letter** | TEC, **regenerated on every download** | Emailed at Ready To Join. Download is allowed in status Ready To Join / Joined / Internship Completed, with an owner check. |
| Attendance form, training application letter | Coordinator (`server/services/documentService.js`) → `server/storage/documents/` | Student downloads them from the Coordinator API |
| Completion certificate | — | Physical, on paper (decision) |

**Offer letter content** (reviewed by the Internship Cell, Oct 2026):

* **Header and signatory:** "Internship Cell".
* **Reference format:** `PU/IC/INT/…`.
* **Rows:** Position / Department, Start Date / Reporting Time, Reporting
  Venue / Duration.
* **Department** is **where the internship happens**: `assignedDepartment`,
  else the ad's only placement department. It is **never** the student's
  academic department.
* **Seal:** reads "PU · INTERNSHIP CELL · OFFICIAL".
* **Removed:** Stipend, Status and Reporting Instructions.
* `offerLetterNotes` still prints.
* All server-rendered dates are in IST: PM2 sets `TZ=Asia/Kolkata`.

---

## 6. Email

* **SMTP source, in order:**
  1. **Admin → System Settings → Email**, stored in `settings.email`
     (`smtpHost`, `smtpPort`, `smtpUsername`, `smtpPassword`, `fromAddress`).
     All four portals read it; it is cached for 60 s and the pooled transport
     is rebuilt when it changes.
  2. The `SMTP_*` env vars.
  3. An **Ethereal** test inbox. This means **no real delivery**, which can be
     mistaken for "mail is working".
* **Production** uses Gmail SMTP (`smtp.gmail.com:587`, sender
  `collegepurposeparul@gmail.com`, Gmail App Password).
* **There is no "send test email" button in Admin.** `POST /api/test/email`
  exists only when `NODE_ENV !== 'production'`.
* **`sendTemplateEmail`** (in every backend) retries 3 times, **never throws**
  (fire-and-forget) and always appends to `emailLogs`. Admin → Email
  Monitoring lists those rows and can resend them, except mails that carried
  credentials.
* **Internship Cell inbox rule** (college decision):
  * The inbox (`COORDINATOR_EMAIL` in TEC, `TEC_NOTIFY_EMAIL` in Coordinator)
    receives **only** `training_completed`, `student_joined` and the
    reject/terminate alerts.
  * **Address (Dec 2026): `internship.communication@paruluniversity.ac.in`.**
    It used to be the sender Gmail itself (`collegepurposeparul@gmail.com`),
    so these mails looked like the system mailing itself. The sender stays
    that Gmail.
  * **Set in Admin → System Settings → Email → "Internship Cell Inbox"**
    (`settings.email.internshipCellInbox`). TEC (`backend/src/email/inbox.ts`)
    and Coordinator (`server/services/email/inbox.js`) read it with a 60 s
    cache, so a change applies within a minute without a restart. Blank =
    the env value (`COORDINATOR_EMAIL` / `TEC_NOTIFY_EMAIL`), which stays as a
    fallback only.
  * There is **no** mail to it for new applications.
* **Advertisement email was REMOVED** (decision, 26 Sep 2026). The college
  mails ads by hand. There is no audience targeting, no `sendEmail` toggle, no
  institute/department email aliases and no `new_advertisement` template.
  **Do not reintroduce any of this.** Institutes and departments remain pure
  signup and placement master data.
* **Outside production no mail reaches its real recipient** (Nov 2026). Local
  copies read the same SMTP settings as the server, so before this guard a
  click on a laptop mailed real students.
  * When `NODE_ENV !== 'production'`, every backend's lowest-level send swaps
    the recipient for **`EMAIL_DEV_REDIRECT`**. The intended address goes into
    the subject as `[DEV → …]`.
  * With `EMAIL_DEV_REDIRECT` unset, nothing is sent.
  * The local `.env` files point it at the owner's own address. Production
    never sets it.
* **Email templates are edited in the Internship Cell portal** (Nov 2026).
  * Emails → **Templates** lists every mail TEC sends: application received,
    interview scheduled, rejection, Selected for Round 2, offer letter,
    training completed and student joined (both to the inbox), terminated,
    internship completed, and the two feedback requests.
  * Officers edit the subject and the message as plain text with
    `{{placeholders}}`, `**bold**`, `> ` highlight boxes, `{{details}}` (the
    details table) and `{{button}}`. The branded header and footer are fixed.
  * Edits are stored in **`emailTemplates`** (TEC-owned; one row per edited
    template; no row = built-in default from
    `backend/src/email/templates/editable.ts`). `sendTemplateEmail` uses the
    saved text.
  * The old Compose tab (manual one-off mails) and `POST /api/emails/send` were
    **removed**.
  * The Coordinator portal's own mails (department reject, terminate, complete)
    still use its built-in text.
* **Testing mail:** send only to the project owner's own address (ask them).
  Never send to real students or college staff.

---

## 7. Master data

* **Institutes:** 39 institute **codes** (PIET, PIT, …) → **211 academic
  departments**, stored in `institutes`.
  * Used only for student signup (cascading dropdown) and the student profile.
  * An institute code or department name is **locked once students are
    registered under it**: Admin returns 409 on rename or delete.
* **Administrative departments:** 78 (ADMISSION CELL, HR DEPARTMENT, IQAC
  Cell, …), stored in `departments`.
  * This is where internships happen: the Round 1 routing and coordinators.
    Ads no longer pick departments (Nov 2026); older ads keep
    `placementDepartments[]` for reference only.
  * **One department = one coordinator.** The Admin "create coordinator"
    dropdown shows only unclaimed departments. The link is stored as
    `departments.coordinatorId/coordinatorName` and `users.department`.
* **Seeding:** Admin `npm run seed:master` loads both lists from
  `backend/src/data/*.json`. It is insert-only and safe to re-run.
* **Source spreadsheets and the original college spec** (`CHANGE_REQUESTS.md`)
  are in the owner's local workspace, not in any repo. Part A3 and Part B.1b/2
  of that spec (email aliases, targeting) are **superseded**; see §6.
* **Display rule:** dropdowns must show full department names. The Select
  popups widen to fit and wrap long names.

---

## 8. Branding and naming

* **Name:** "Internship Cell" everywhere users can see it: UI, emails, PDFs.
  * Never "TEC Cell", "Technical Events Cell", "Training & Placement" or
    "T&P".
  * Internal identifiers keep their old names: `tec-backend`, the role
    `internship_cell`, and the status key `Returned to TEC Cell`, which is
    displayed as "Returned to Internship Cell".
* **Logo:** "Parul University | NAAC A++".
  * Masters (`parul-university-logo.svg`, `-white.svg`, `-icon.svg`) are in
    the owner's workspace root.
  * Copies are in each frontend's `public/` and in TEC
    `backend/src/assets/` as PNGs for the PDFs.
  * It is used for favicons, sidebars (`h-9`), login pages and PDFs.
* **Fonts:** Inter and JetBrains Mono are **self-hosted** via `next/font/local`
  in `frontend/src/app/fonts/` of both Next apps. Never use
  `next/font/google`: the production server cannot resolve DNS at build time
  (§10).

---

## 9. Local development

```bash
# backends (each from its own folder, needs its .env)
cd internship_officer/backend            && npm run dev   # :4000  (tsx watch)
cd admin-internshipcell/backend          && npm run dev   # :4100
cd Parul-Student-Portal/server           && npm run dev   # :5002  (nodemon)
cd Parul-respective-cell-portal/server   && npm run dev   # :5001
# frontends
cd internship_officer/frontend           && npm run dev   # :3000
cd admin-internshipcell/frontend         && npm run dev   # :3100
cd Parul-Student-Portal                  && npm run dev   # :5173
cd Parul-respective-cell-portal          && npm run dev   # :5174
```

* The Next apps proxy `/api` to their backend through rewrites (`API_ORIGIN`).
  `NEXT_PUBLIC_API_BASE_URL` makes the browser call the backend directly.
* The Student SPA needs `VITE_STUDENT_API_URL`, `VITE_TEC_API_URL` and
  `VITE_COORDINATOR_API_URL`. The TEC and Coordinator URLs are **required**,
  with no fallback.
* The Coordinator SPA needs `VITE_API_URL`.
* `GET /api/health` returns 200 **without** querying the DB, so a 200 does not
  prove Mongo is connected. Check the "MongoDB connected" log line.
* Next 16 keeps a dev lock in `.next/dev`. A stale lock blocks restart: delete
  that folder.
* TEC/Admin type builds: `npm run build` (`tsc && tsc-alias`) outputs to
  `dist/backend/src/server.js`. `models.ts` uses a loose-schema type escape to
  avoid a tsc out-of-memory crash; keep it.

---

## 10. Production deployment

### The server

* Ubuntu 24.04 VM, internal IP `10.3.0.39`, user **`devops`**, **no sudo**.
  * Nginx, TLS certificates, systemd and DNS belong to the university IT team.
* Node 22 via `nvm`; PM2 runs as `devops`.
* **Layout** (`APP_ROOT=/home/devops/app`):

  ```
  /home/devops/app/{deploy, internship_officer, admin-internshipcell,
                    Parul-Student-Portal, Parul-respective-cell-portal}
  ```

  Each is its own git clone on `main`.
* **Process file:** `deploy/ecosystem.config.js`. It defines 6 PM2 apps (4
  backends + 2 Next servers) and sets `NODE_ENV=production`,
  `TZ=Asia/Kolkata`, a 12 s `kill_timeout` and memory restarts.
* **Nginx** routes by hostname. The template is `deploy/nginx.conf`; the live
  config needs root to install, so it goes through IT.
  * The two **Vite SPAs are served straight from each repo's `dist/`**, so
    `deploy/redeploy.conf` on the server should set `STATIC_STUDENT=` and
    `STATIC_COORDINATOR=` **empty**. With the defaults (`/var/www/...`) the
    copy step fails without sudo.
  * `/api` and `/socket.io` are proxied to the backends.
* **Env files:** created once on the server by `deploy/make-env.sh`, which
  writes 8 `.env` files (4 backends + 4 frontend `.env.production`) and
  generates the secrets. They are `chmod 600` and never committed.
  `deploy/ENV_REFERENCE.md` lists every variable.

### Shipping a change

1. Build and test locally, then push to `main` in the portal's repo. **Whatever
   is on `main` ships.**
2. On the server: `cd ~/app/deploy && ./redeploy.sh`.
   * It pulls all repos and rebuilds **only the parts whose files changed**.
   * It builds before it reloads: a failed build leaves the running version
     untouched and rewinds the checkout.
   * It installs dependencies only when a lockfile or package manifest
     changed. Edits under TEC/Admin `shared/` source do **not** trigger
     `npm ci`.
   * It health-checks the backends.
   * Flags: `--dry-run`, `--force`, `--only <tec|admin|student|coordinator>`,
     `--rollback <portal>`. A `deploy/HOLD` file pauses runs.
   * Log: `LOG_FILE` in `redeploy.conf` (use `~/redeploy.log`; the default
     `/var/log/...` is not writable without sudo).
3. **No cron jobs** run on the server for now (removed Dec 2026, to be added
   later): deploys are run by hand.

### Known server limitations (Oct 2026)

* **DNS on the server is broken** (`127.0.0.53` resolves nothing), although
  outbound HTTPS by IP works. Workarounds in place:
  * Git: `git config --global http.curloptResolve` pins GitHub's IPs. Remove it
    once IT fixes DNS: `git config --global --unset-all http.curloptResolve`.
  * Builds must need **no network**, hence the self-hosted fonts.
  * **Adding or upgrading an npm dependency will fail on the server** until
    DNS is fixed (`npm ci` cannot reach the registry).
* **Reboots:** `pm2 startup` needs sudo, so nothing comes back on its own
  after a reboot. Start `mongod --config ~/mongo/mongod.conf` and run
  `pm2 resurrect` by hand. Run `pm2 save` after changing processes
  (redeploy.sh does).
* **Backups:** not automated yet (planned). Take a manual `mongodump` before
  every deploy and before any destructive step; see DEPLOYMENT.md, "Backups
  and reboots".
* **Cron (Dec 2026):** the nightly-backup and `@reboot` scripts
  (`deploy/backup.sh`, `deploy/boot.sh`, commit `a2f102c` and earlier) were
  removed until the owner decides to deploy them. Restore with
  `git checkout a2f102c -- backup.sh boot.sh`.
* **SMTP and the broken DNS** (Nov 2026). With DNS down, nodemailer cannot
  resolve `smtp.gmail.com` (`getaddrinfo EAI_AGAIN`). Old processes kept
  sending on a cached address; the 27 Nov restart lost it and mail stopped.
  * Every backend now picks the SMTP address in `email/smtpAddress` (TS:
    `backend/src/email/smtpAddress.ts`; JS: `server/services/email/smtpAddress.js`).
  * **Order:**
    1. `SMTP_HOST_IP` in the `.env`, a manual pin.
    2. The system resolver; if it answers, nothing changes.
    3. DNS-over-HTTPS to `https://1.1.1.1` and then `https://8.8.8.8` (by IP,
       so no DNS is needed), cached for 10 min.
  * **TLS:** in cases 1 and 3 it connects to the IP with `servername` set to
    the real host, so the certificate is still checked against
    `smtp.gmail.com`.
  * **Recovery:** a network or DNS error drops the transport, so the next
    send looks the address up again.
  * **Logs:** look for `via: "dns-over-https"` in the "Email transport:
    configured SMTP" line.

### Data maintenance scripts (Admin backend, `cd ~/app/admin-internshipcell/backend`)

| Command | Effect | Guard |
|---|---|---|
| `npm run seed:mongo` | Creates the first admin, an optional officer and the `settings` singleton | Never resets an existing password unless `SEED_ADMIN_FORCE_PASSWORD=true` |
| `npm run seed:master` | Institutes + administrative departments | Insert-only |
| `npm run seed:breakglass` | Hidden emergency admin | Strong-password checks |
| `SEED_WIPE_CONFIRM=WIPE-DEMO-DATA [SEED_WIPE_LOGS=true] npm run seed:wipe-demo` | **Destructive.** Deletes students, applications, ads, trainings, notifications, emailLogs, sessions, and **student + coordinator users**. With `SEED_WIPE_LOGS=true` it also deletes auditLogs, securityEvents and rateLimits. Keeps admin/officer users, departments, institutes and settings. | Confirm token + `MONGODB_DB_NAME` must match the connected DB |
| `npm run repair:deleted-students [-- --apply]` | Releases enrollment numbers of deleted students | Report-only by default |
| `npm run cleanup:ad-email [-- --apply]` | Strips ad-email leftovers (aliases, targeting) | Report-only by default; already applied in production |

* **After a wipe:** delete generated PDFs with
  `find …/storage/{documents,resumes} -type f ! -name .gitkeep -delete`, then
  log in again and **re-create coordinators** in Admin.
* **Never run TEC's `npm run seed` (`backend/src/seed.ts`) against
  production.** It deletes and re-inserts ads, applications and logs.
* `createUser.ts` (TEC and Admin) falls back to a weak default password; avoid
  it.

---

## 11. Decision log (why things are the way they are)

| When | Decision | Why |
|---|---|---|
| Jul 2026 | Four separate repos and backends, **one shared MongoDB**, single-writer ownership law, sync through change streams | Teams and portals evolved separately; merging was rejected |
| Jul 2026 | `applications.status` is a **physical, persisted** field. TEC projects the training state into it. | The Student portal reads stored status |
| Jul 2026 | Production on **one VPS with PM2 + Nginx**; TEC/Admin fork ×1; Student/Coordinator clustered | Simplicity; the change-stream and socket constraints |
| Jul 2026 | `COOKIE_SAMESITE` made env-driven | Render ↔ Vercel cross-site testing needed `none` |
| 22 Jul 2026 | College restructure (`CHANGE_REQUESTS.md`): **Cell → Department**; 78 admin departments with one coordinator each; 39 institutes / 211 academic departments for signup, **locked after signup**; ads visible to all students; routing radio at interview-complete; **Rejected by Department** and **Terminated** statuses; the Internship Cell inbox gets only milestone mails | College requirements |
| Jul–Sep 2026 | Audit 500-row cap → **TTL retention (730 d)**; student logins not audited | Public endpoints could evict Admin audit rows |
| Sep 2026 | SMTP configured in **Admin System Settings**, shared by all portals, with env as fallback | One place to change mail credentials |
| Sep 2026 | Student **email verification** before first login | Proves ownership of the college address |
| 26 Sep 2026 | **Ad email, aliases and targeting removed**; the data was cleaned (`cleanup:ad-email`) | "Major decision": the college sends ad mail manually |
| 26 Sep 2026 | Unified Parul NAAC A++ logo; **"Internship Cell" naming** everywhere; T&P / Training & Placement mentions removed | Branding |
| 5 Oct 2026 | Offer letter reworked: fields, wording, department = placement department, PU seal | Reviewed by the Internship Cell |
| 5 Oct 2026 | Fonts self-hosted; `redeploy.sh` never uses sudo and never prompts for git credentials | The server has no sudo, no DNS and no TTY |
| 5 Oct 2026 | **Go-live wipe** of test data (logs too) | Clean slate |
| 6 Oct 2026 | Unactivated signups free up 24 h after the last link; login says "not activated" | Students whose mail failed were locked out forever |
| 7 Oct 2026 | An outside security test hit production: `sectest_*` / `ratelimit*` signups, and brute force on a non-existent `admin@paruluniversity.ac.in`. Role injection was blocked, unverified accounts could not log in, and the unknown email gave no foothold. | Signup rate limits are lenient **by design** (campus NAT); a separate stricter signup limit is a possible improvement |
| Nov 2026 | **Placement department moved from the ad to Round 1**: ads have no department; at Round 1 the officer picks any department, which becomes the post department. Ads lists dropped the Department column/filter. | Internship Cell decision |
| Nov 2026 | Interview renamed **Round 1**, department training **Round 2**; "Selected For Training" shown as "Selected for Round 2" (label only). TEC Applications page: all rows in one scroll, Semester column, no CGPA/Attendance/Min CGPA. TEC + Admin data tables lost pagination; log tables keep it. | Internship Cell request |

---

## 12. Rules for coding agents

1. **Ask before behavioural or "major" changes**, and when anything is
   unclear. The owner (Arpit) often writes in Hinglish. Keep other features
   untouched when asked to change one.
2. **Commits:** never add AI co-author or "Generated with" trailers. Push only
   when the owner asks.
3. **Do not edit `.env` files or secrets** unless explicitly asked. Never
   commit them. The repos are public.
4. **Test email only to the owner's own address.** Never mail real students
   or college staff from tests.
5. **Production:** you have no access, and you never run destructive commands
   for the owner without an explicit request. Give the owner commands to run,
   with a backup step first.
6. **Respect ownership** (§3). If a feature needs another portal's collection,
   go through that portal's API or a change stream, or ask.
7. **Adding a status, email template, audit action or notification type**
   means updating every map, or values silently fall back:
   * TEC: `shared/constants.ts`, `STATUS_FROM_SHARED` (mappers), `AUDIT_ACTIONS`
     (TEC `recordAudit` **throws** on unknown actions → 500 after a partial
     write), `EMAIL_TEMPLATE_LABELS`, `NOTIFICATION_TYPES`.
   * Student: `server/utils/mappers.js` `STATUS_MAP`,
     `applicationWatcher.js` `STATUS_MESSAGES`, `StatusBadge`.
   * Coordinator: `utils/mappers.js` `deriveStatus`.
   * Admin: the analytics/report status mapping.
8. **New field on a strict TEC/Admin model** → declare it in
   `backend/src/db/models.ts` first, or it is dropped silently.
9. **Next.js 16** has breaking changes: read `frontend/AGENTS.md` and
   `node_modules/next/dist/docs/` before writing Next code. No build-time
   network fetches.
10. **Never** reintroduce ad email or aliases (§6). Never cluster TEC/Admin
    backends (§5). Never use "TEC Cell" or "T&P" in user-facing text (§8).
11. Keep this file true: if you change something listed here, update all five
    copies.
12. **After fixing a production problem, add it to Admin → Problem Log →
    Incident history** (what happened, why, the fix). When a new kind of
    error keeps appearing, add it to `KNOWN_CAUSES` in all four
    `utils/problemLog` copies.

---

## 13. Known issues and tech debt (verified against the code, 27 Oct 2026)

| # | Where | Issue |
|---|---|---|
| 1 | Student portal statuses and rejection reasons | **Fixed Nov 2026:** `Rejected by Department` and `Terminated` map to themselves (they used to fall back to `Applied`, with a Withdraw button). **Decision: the portal never shows a student a rejection reason.** `server/utils/mappers.js` (`STUDENT_NOTES`) replaces the staff-written timeline text of Rejected / Rejected by Department / Terminated with a fixed message. **Still open:** the Coordinator's `department_rejected` and `terminated` mails to the student include the reason. |
| 2 | Admin settings page | **Fixed Nov 2026:** a blank, whitespace or `********` SMTP password now keeps the stored one (frontend omits it, backend ignores it). It used to wipe the Gmail App Password whenever the Email card was saved. |
| 3 | TEC `/auth/refresh` | Doesn't re-check `status` / `isDeleted`, so a suspended or deleted officer keeps a session for up to 7 days. Admin is safe because it is session-backed; Student and Coordinator were fixed in Nov 2026 (§4). |
| 4 | Student, Coordinator APIs | Data routes check only the JWT, so a suspended account keeps reading for up to 15 minutes, until its access token expires or the tab re-checks `/auth/me`. |
| 5 | Student `/me/profile` | Lets students edit institute, department and semester, contradicting "locked after signup". `degree` and `passingYear` are now validated and saved (Dec 2026; before that every save dropped them). |
| 6 | TEC projector | Writes `status` but not `applicationStatus`; reads rely on `applicationStatus ?? status` plus the read-time training overlay |
| 7 | TEC / Admin data layer | **Mostly fixed Nov 2026.** TEC applications: one shared enriched copy in `applicationRepo` (dropped on every non-GET request, on change-stream events for applications/students/trainings/ads, and after 15 s); id lookups and the application audit history use DB filters; `enrich` runs its three lookups in parallel; notifications are pre-filtered in the DB; Email Logs page in the DB (skip/limit) when there is no legacy `mailLogs`. Both backends remember the collection list for 60 s. Admin: the same applications copy for dashboard/analytics/reports; email and security totals are DB counts (`countBy`), including the per-event alert-threshold check. **Still full reads (small collections):** ads, users, departments. |
| 8 | Email | `emailLogs.provider` reflects env only. Coordinator ignores `settings.fromAddress`. |
| 9 | Socket.IO (TEC, Admin) | **Fixed Nov 2026:** the handshake requires the portal's access cookie and role (Admin: also a live session row); sockets are dropped within a minute when the token expires or the session is revoked, and the client reconnects. Note: in local dev the Next app does not proxy `/socket.io`, so live updates only work in production (Nginx). |
| 10 | TEC notifications | `audience` is not in the strict schema and is dropped; officer feed works through a shape fallback |
| 11 | Admin root `npm run seed` | Broken: there is no backend `seed` script |
| 12 | Student and Coordinator notifications | Training notifications to students carry `assignedDepartment`, so they also show in the coordinator feed |
| 14 | Coordinator notifications | **Fixed Dec 2026:** the Coordinator's `Notification` model (empty `strict:false` schema) let Mongoose's built-in `id` virtual swallow the `id` it set, so rows were stored without an id. The unique `notifications.id` index allows one such row; every later insert failed with E11000. Department reject / terminate then answered 500 after the status change and **before their emails**; training notifications to students never arrived. Fixed with `id: false` on the schema. The Coordinator's reject / terminate / complete mails now also log their `applicationId`. |
| 13 | Ops | Server DNS broken (SMTP works around it, §10); no cron jobs: no automatic deploys, no automatic backups, no reboot recovery (§10). Manual dumps only. |
