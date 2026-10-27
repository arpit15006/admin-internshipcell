> **Stale reference (written Jul 2026).** Parts of this file no longer match the code. Read `SYSTEM.md` and `AGENTS.md` at the repo root first; where they disagree, the code wins, then `SYSTEM.md`.

# Admin Portal — Maintenance Notes

Feature-complete and frozen — bug fixes, dependency updates, and maintenance only.
Admin is a mature real backend already on MongoDB; this phase applied security
parity + envelope consistency + documentation. The items below are **verified
findings deferred to a build environment** (the repo has no installed
`node_modules`, so TypeScript changes to this workspace cannot be
compiled/verified here — untested refactors are intentionally not applied).

## Applied this phase
- **JWT secrets now required** (no dev fallback) — `config/env.ts`.
- **Error envelope** now returns `error` alongside `message` — `middleware/errorHandler.ts`.
- Full `docs/` set added.

## Deferred cleanup (requires a build + verification pass)
- **Legacy JSON store** — `repositories/json/*`, `repositories/jsonStore.ts`,
  `backend/src/data/*.json`, and `seed.ts` (JSON writer). Dead at runtime
  (`env.db` is a const `'mongo'`), but `seed.ts` and `mongo/systemRepos.ts`
  (imports `DEFAULT_SETTINGS` from `json/systemRepos`) still reference the JSON
  layer, so removal requires relocating `DEFAULT_SETTINGS` + reworking the seed.
  `seedMongo.ts` is the real seeder.
- **Orphan `attendance` collection alias** in `utils/compatibility.ts` — declared
  (`attendance`/`attendanceRecords`/`dailyAttendance`) with no model/repo/consumer.
- **`MASS_DELETION_ATTEMPT`** security-event type — declared, never emitted.
- **`normalizeShared.ts` / `createUser.ts`** — one-off maintenance scripts (kept
  intentionally; run manually).
- **Duplicate collection schemas** — `users`/`advertisements`/`applications`/
  `auditLogs`/`emailLogs`/`notifications` are modeled here **and** in the TEC
  backend; consolidating into a shared package is a cross-portal effort (see the
  workspace `shared-contracts/` reference module).

## Security hardening backlog (see SECURITY.md)
- Hash `cells.loginId`/`loginPassword` (currently plaintext) or fold cell login
  into the standard bcrypt `users` flow.
- Replace `Math.random` in `generatePassword` with a CSPRNG.

## Cross-portal invariants (do not break)
- Admin writes only governance collections; it **reads** workflow collections for
  analytics and never mutates them.
- Admin provisions the accounts the other portals authenticate (coordinator ↔
  cell, internship_cell officer); student accounts self-register.
- `auditLogs` / `notifications` are shared, single-model collections.

## Known limitations
- No automated tests; not build-verified in this repo (run `npm run typecheck` /
  `build` + `npm audit` in CI).
- Analytics/reports read the aggregated collections in-memory (compatibility
  layer) — fine at current scale; add aggregation pipelines + indexes for growth.

## Future enhancements (out of scope)
- Granular permissions/ACLs (currently binary admin-or-nothing), aggregation-
  pipeline analytics, canonical shared collection models, session-revocation
  denylist.
